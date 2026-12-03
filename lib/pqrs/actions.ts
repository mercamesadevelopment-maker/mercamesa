import type { SupabaseClient } from '@supabase/supabase-js';
import { getPqrsReason, type PqrsLiable } from './reasons';
import { viewerOf, type PqrsActor } from './actor';
import { areOwnUploads, attachUploads, FOTO_NO_VALIDA } from './storage';
import { notifyPqrs } from './notify';
import { PqrsInputError } from './errors';
import { MAX_DESCRIPTION, MAX_PHOTOS } from './rules';
import { BLOCK_REASON } from './queries';
import { blockBuyer, getBlockOfPqrs, liftBlock } from '@/lib/stores/buyer-blocks';
import {
  convertRefundToMoney,
  createRefundForPqrs,
  markRefundPaid,
  voidStoreCharge,
  type RefundLiable,
} from './refunds';
import type { PqrsOutcome, PqrsViewer } from './types';

/**
 * Lo que se le puede hacer a una PQRS ya radicada: escribir, responder como
 * tienda, resolver.
 */

interface PqrsRow {
  id: string;
  code: string;
  reason: string;
  status: string;
  opened_by: string;
  opened_as: string;
  store_id: string | null;
  buyer_id: string | null;
  description: string;
  order_id: string | null;
  store_order_id: string | null;
}

async function loadForAction(
  service: SupabaseClient<any>,
  actor: PqrsActor,
  id: string
): Promise<{ pqrs: PqrsRow; viewer: PqrsViewer }> {
  const { data: pqrs } = await service
    .from('pqrs')
    .select('id, code, reason, status, opened_by, opened_as, store_id, buyer_id, description, order_id, store_order_id')
    .eq('id', id)
    .maybeSingle();

  const viewer = pqrs ? viewerOf(actor, pqrs) : null;
  // Sin acceso se responde igual que si no existiera.
  if (!pqrs || !viewer) throw new PqrsInputError('No encontramos esa PQRS.', 404);

  return { pqrs, viewer };
}

/** A quién avisarle de algo que hizo `viewer`: a los demás que ven el caso. */
function others(pqrs: PqrsRow, viewer: PqrsViewer): ('opener' | 'store' | 'admins')[] {
  const tiendaLoVe = pqrs.opened_as === 'seller' || Boolean(getPqrsReason(pqrs.reason)?.storeSees);
  const todos: ('opener' | 'store' | 'admins')[] = ['opener', 'admins'];
  if (tiendaLoVe && pqrs.opened_as === 'buyer') todos.push('store');

  if (viewer === 'admin') return todos.filter((a) => a !== 'admins');
  if (viewer === 'buyer') return todos.filter((a) => a !== 'opener');
  // Tendero: si el caso lo abrió su tienda, él es el «opener».
  return pqrs.opened_as === 'seller' ? ['admins'] : ['opener', 'admins'];
}

export async function addPqrsMessage(
  service: SupabaseClient<any>,
  actor: PqrsActor,
  id: string,
  input: { body?: unknown; isInternal?: unknown; attachments?: unknown; clientIdempotencyKey?: string | null }
): Promise<void> {
  const { pqrs, viewer } = await loadForAction(service, actor, id);

  if (pqrs.status === 'resolved' && viewer !== 'admin') {
    throw new PqrsInputError('Este caso ya está resuelto. Si el problema sigue, radica uno nuevo.', 409);
  }

  const body = String(input.body ?? '').trim();
  const attachments = Array.isArray(input.attachments) ? (input.attachments as string[]) : [];

  if (!body) throw new PqrsInputError('Escribe un mensaje.');
  if (body.length > MAX_DESCRIPTION) {
    throw new PqrsInputError(`El mensaje no puede pasar de ${MAX_DESCRIPTION} caracteres.`);
  }
  if (attachments.length > MAX_PHOTOS) throw new PqrsInputError(`Puedes adjuntar hasta ${MAX_PHOTOS} fotos.`);
  if (!areOwnUploads(actor.userId, attachments)) throw new PqrsInputError(FOTO_NO_VALIDA);

  // Solo un admin deja notas internas; de cualquier otro, la marca se ignora.
  const isInternal = viewer === 'admin' && input.isInternal === true;

  const { data: mensaje, error } = await service
    .from('pqrs_messages')
    .insert({
      pqrs_id: id,
      author_id: actor.userId,
      author_as: viewer,
      body,
      is_internal: isInternal,
      client_idempotency_key: input.clientIdempotencyKey ?? null,
    })
    .select('id')
    .single();

  if (error || !mensaje) throw new Error(`No se pudo guardar el mensaje: ${error?.message ?? ''}`);

  try {
    await attachUploads(service, { pqrsId: id, messageId: mensaje.id, userId: actor.userId, paths: attachments });
  } catch (err) {
    await service.from('pqrs_messages').delete().eq('id', mensaje.id);
    throw err instanceof Error ? new PqrsInputError(err.message) : err;
  }

  // Para que el listado ordene por actividad.
  await service.from('pqrs').update({ updated_at: new Date().toISOString() }).eq('id', id);

  if (!isInternal) {
    await notifyPqrs(service, {
      pqrs,
      audiences: others(pqrs, viewer),
      actorId: actor.userId,
      title: 'Nuevo mensaje en una PQRS',
      message: 'Hay un mensaje nuevo en el caso.',
    });
  }
}

/**
 * La tienda responde un caso de un comprador.
 *
 * Si acepta, el caso queda aprobado sin pasar por el admin: la tienda es quien
 * asume el costo y ya dijo que sí. Si rechaza, decide MercaMesa.
 */
export async function respondAsStore(
  service: SupabaseClient<any>,
  actor: PqrsActor,
  id: string,
  input: { decision?: unknown; notes?: unknown }
): Promise<void> {
  const { pqrs, viewer } = await loadForAction(service, actor, id);

  // El admin no responde por la tienda: para eso tiene «resolver».
  if (viewer !== 'seller' || pqrs.opened_as !== 'buyer') {
    throw new PqrsInputError('Solo el equipo del comercio puede responder este caso.', 403);
  }

  const acepta = input.decision === 'accept';
  if (!acepta && input.decision !== 'reject') throw new PqrsInputError('Indica si aceptas o no el reclamo.');

  const notes = String(input.notes ?? '').trim();
  if (!acepta && notes.length < 10) {
    throw new PqrsInputError('Explica por qué no aceptas el reclamo: lo leerán el comprador y MercaMesa.');
  }

  if (pqrs.status !== 'awaiting_store') {
    throw new PqrsInputError('Este caso ya no está esperando al comercio.', 409);
  }

  // Aceptar es aceptar la devolución: el comprador recibe su saldo y a la
  // tienda se le descuenta el valor de esos productos. Va antes de cerrar el
  // caso y es idempotente, así que un reintento no acredita dos veces.
  const reason = getPqrsReason(pqrs.reason);
  if (acepta && reason && reason.refund !== 'none') {
    await createRefundForPqrs(service, {
      pqrs,
      scope: reason.refund,
      liable: 'store',
      actorId: actor.userId,
    });
  }

  const ahora = new Date().toISOString();
  const cambio = acepta
    ? {
        status: 'resolved',
        outcome: 'approved',
        // Quien acepta asume: la respuesta de la tienda es justamente eso.
        liable: 'store',
        store_response: 'accepted',
        resolved_by: actor.userId,
        resolved_at: ahora,
        resolution_notes: notes || 'El comercio aceptó el reclamo.',
      }
    : { status: 'in_review', store_response: 'rejected' };

  // El `eq` sobre el estado es lo que evita que dos respuestas a la vez —o una
  // respuesta y el vencimiento del plazo— pisen la una a la otra.
  const { data: actualizado, error } = await service
    .from('pqrs')
    .update({ ...cambio, store_responded_at: ahora, store_responded_by: actor.userId })
    .eq('id', id)
    .eq('status', 'awaiting_store')
    .select('id');

  if (error) throw new Error(`No se pudo guardar la respuesta: ${error.message}`);
  if (!actualizado?.length) {
    throw new PqrsInputError('Este caso ya no está esperando al comercio.', 409);
  }

  await service.from('pqrs_messages').insert({
    pqrs_id: id,
    author_id: actor.userId,
    author_as: 'seller',
    body: acepta
      ? notes || 'El comercio aceptó el reclamo.'
      : `El comercio no aceptó el reclamo: ${notes}`,
  });

  await notifyPqrs(service, {
    pqrs,
    audiences: acepta ? ['opener'] : ['opener', 'admins'],
    actorId: actor.userId,
    title: acepta ? 'El comercio aceptó el reclamo' : 'El comercio respondió el reclamo',
    message: acepta
      ? 'El comercio aceptó el reclamo y el caso quedó aprobado.'
      : 'El comercio no aceptó el reclamo. El caso pasa a revisión de MercaMesa, que tomará la decisión.',
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const OUTCOMES: PqrsOutcome[] = ['approved', 'rejected', 'answered'];
const LIABLES: PqrsLiable[] = ['store', 'logistics', 'platform', 'buyer'];

const TITULO_RESULTADO: Record<PqrsOutcome, string> = {
  approved: 'PQRS aprobada',
  rejected: 'PQRS resuelta: no procede',
  answered: 'PQRS respondida',
};

/** El admin cierra el caso. */
export async function resolvePqrs(
  service: SupabaseClient<any>,
  actor: PqrsActor,
  id: string,
  input: { outcome?: unknown; liable?: unknown; notes?: unknown; refund?: unknown; quantities?: unknown }
): Promise<void> {
  const { pqrs, viewer } = await loadForAction(service, actor, id);
  if (viewer !== 'admin') throw new PqrsInputError('Solo un administrador puede resolver el caso.', 403);

  const outcome = input.outcome as PqrsOutcome;
  if (!OUTCOMES.includes(outcome)) throw new PqrsInputError('Indica el resultado del caso.');

  const notes = String(input.notes ?? '').trim();
  if (notes.length < 10) {
    throw new PqrsInputError('Escribe la respuesta: es lo que lee quien radicó el caso.');
  }

  const liable = input.liable ? (input.liable as PqrsLiable) : null;
  if (liable && !LIABLES.includes(liable)) throw new PqrsInputError('El responsable no es válido.');

  if (pqrs.status === 'resolved') throw new PqrsInputError('Este caso ya estaba resuelto.', 409);

  // Aprobar una solicitud de bloqueo ES bloquear. Va antes de cerrar el caso:
  // si el bloqueo no se pudiera registrar, el caso no debe quedar «aprobado»
  // con el comprador comprando igual.
  // Qué se devuelve. Por defecto, lo que dice el motivo; el admin puede
  // cambiarlo (devolver el pedido entero, o aprobar sin devolución).
  const porDefecto = getPqrsReason(pqrs.reason)?.refund ?? 'none';
  const refund = input.refund === undefined || input.refund === null ? porDefecto : input.refund;
  if (refund !== 'items' && refund !== 'order' && refund !== 'none') {
    throw new PqrsInputError('El tipo de devolución no es válido.');
  }

  if (outcome === 'approved' && refund !== 'none') {
    if (porDefecto === 'none') {
      throw new PqrsInputError('Este motivo no lleva devolución.');
    }
    if (liable !== 'store' && liable !== 'logistics' && liable !== 'platform') {
      throw new PqrsInputError('Indica quién asume la devolución: el comercio o MercaMesa.');
    }
    await createRefundForPqrs(service, {
      pqrs,
      scope: refund,
      liable: liable as RefundLiable,
      quantities: isRecord(input.quantities) ? (input.quantities as Record<string, number>) : undefined,
      actorId: actor.userId,
    });
  }

  if (pqrs.reason === BLOCK_REASON && outcome === 'approved') {
    if (!pqrs.store_id || !pqrs.buyer_id) {
      throw new PqrsInputError('La solicitud no tiene comercio o comprador: no se puede bloquear.');
    }
    await blockBuyer(service, {
      storeId: pqrs.store_id,
      buyerId: pqrs.buyer_id,
      pqrsId: pqrs.id,
      reason: pqrs.description,
      blockedBy: actor.userId,
    });
  }

  const { data: actualizado, error } = await service
    .from('pqrs')
    .update({
      status: 'resolved',
      outcome,
      liable: outcome === 'approved' ? liable : null,
      resolved_by: actor.userId,
      resolved_at: new Date().toISOString(),
      resolution_notes: notes,
    })
    .eq('id', id)
    .neq('status', 'resolved')
    .select('id');

  if (error) throw new Error(`No se pudo resolver el caso: ${error.message}`);
  if (!actualizado?.length) throw new PqrsInputError('Este caso ya estaba resuelto.', 409);

  await service.from('pqrs_messages').insert({
    pqrs_id: id,
    author_id: actor.userId,
    author_as: 'admin',
    body: notes,
  });

  await notifyPqrs(service, {
    pqrs,
    audiences: others(pqrs, 'admin'),
    actorId: actor.userId,
    title: TITULO_RESULTADO[outcome],
    message: 'MercaMesa resolvió el caso. Entra a verlo para leer la respuesta.',
  });
}

/**
 * El admin levanta el bloqueo que salió de una solicitud.
 *
 * El caso sigue resuelto y aprobado —lo fue—; lo que cambia es que el bloqueo ya
 * no está vigente, y queda escrito por qué.
 */
export async function liftPqrsBlock(
  service: SupabaseClient<any>,
  actor: PqrsActor,
  id: string,
  input: { notes?: unknown }
): Promise<void> {
  const { pqrs, viewer } = await loadForAction(service, actor, id);
  if (viewer !== 'admin') throw new PqrsInputError('Solo un administrador puede levantar un bloqueo.', 403);

  const notes = String(input.notes ?? '').trim();
  if (notes.length < 10) throw new PqrsInputError('Explica por qué se levanta el bloqueo.');

  const block = await getBlockOfPqrs(service, id);
  if (!block || block.liftedAt) throw new PqrsInputError('Este caso no tiene un bloqueo vigente.', 409);

  const levantado = await liftBlock(service, { blockId: block.id, liftedBy: actor.userId, notes });
  if (!levantado) throw new PqrsInputError('Este caso no tiene un bloqueo vigente.', 409);

  await service.from('pqrs_messages').insert({
    pqrs_id: id,
    author_id: actor.userId,
    author_as: 'admin',
    body: `Se levantó el bloqueo: ${notes}`,
  });

  await notifyPqrs(service, {
    pqrs,
    audiences: ['opener'],
    actorId: actor.userId,
    title: 'Se levantó un bloqueo',
    message: 'MercaMesa levantó el bloqueo de un comprador en tu comercio. Entra al caso para ver el motivo.',
  });
}

/**
 * Lo que el administrador puede hacer con una devolución ya creada:
 *
 * - `to_money`: el comprador exigió su dinero. Se le quita el saldo y queda un
 *   reembolso pendiente, que se paga por fuera de la plataforma.
 * - `mark_paid`: ese reembolso ya se pagó; se guarda la referencia.
 * - `void_store_charge`: la tienda no debía asumirlo; lo asume MercaMesa.
 *
 * Cada una deja constancia en la conversación del caso.
 */
export async function runRefundAction(
  service: SupabaseClient<any>,
  actor: PqrsActor,
  id: string,
  input: { action?: unknown; notes?: unknown }
): Promise<void> {
  const { pqrs, viewer } = await loadForAction(service, actor, id);
  if (viewer !== 'admin') {
    throw new PqrsInputError('Solo un administrador puede modificar una devolución.', 403);
  }

  const notes = String(input.notes ?? '').trim();
  let constancia: string;
  let avisar: ('opener' | 'store')[];

  if (input.action === 'to_money') {
    await convertRefundToMoney(service, id, actor.userId);
    constancia = 'La devolución se hará en dinero en lugar de saldo a favor. MercaMesa te contactará para el reembolso.';
    avisar = ['opener'];
  } else if (input.action === 'mark_paid') {
    if (notes.length < 4) throw new PqrsInputError('Escribe la referencia del reembolso (número de transferencia o de reversión).');
    await markRefundPaid(service, id, actor.userId, notes);
    constancia = `El reembolso en dinero ya se realizó. Referencia: ${notes}`;
    avisar = ['opener'];
  } else if (input.action === 'void_store_charge') {
    if (notes.length < 10) throw new PqrsInputError('Explica por qué se le quita el descuento al comercio.');
    await voidStoreCharge(service, id, actor.userId, notes);
    constancia = `Se quitó el descuento al comercio; la devolución la asume MercaMesa. Motivo: ${notes}`;
    avisar = ['store'];
  } else {
    throw new PqrsInputError('La acción no es válida.');
  }

  await service.from('pqrs_messages').insert({
    pqrs_id: id,
    author_id: actor.userId,
    author_as: 'admin',
    body: constancia,
    // Lo del descuento es entre MercaMesa y la tienda: el comprador no lo lee.
    is_internal: input.action === 'void_store_charge',
  });

  await notifyPqrs(service, {
    pqrs,
    audiences: avisar,
    actorId: actor.userId,
    title: 'Novedad en una devolución',
    message: 'Hay una novedad en la devolución de un caso. Entra a verlo.',
  });
}
