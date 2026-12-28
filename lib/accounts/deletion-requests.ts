import type { SupabaseClient } from '@supabase/supabase-js';
import { accountClosedEmail, accountDeletedEmail, sendEmail } from '@/lib/email/resend';
import { formatCOP } from '@/lib/utils/format';
import { anonymizeAccount } from './anonymize-account';
import { rememberClosedEmail } from './closed-emails';
import { SELF_DELETION_DEACTIVATION_REASON } from './self-deletion-rules';

/**
 * Las solicitudes para eliminar la cuenta de un comprador con saldo a favor
 * (`account_deletion_requests`).
 *
 * El saldo es dinero del comprador, así que la cuenta no se suprime con saldo
 * (`creditBlock`). Contabilidad le devuelve el dinero por fuera —a los
 * compradores no se les pide cuenta bancaria—, lo registra con su referencia y en
 * ese momento la cuenta se suprime. Lo usan el comprador (Mi Cuenta), el
 * superadmin (Usuarios → «Suprimir datos») y el cierre por inactividad.
 */

export type DeletionOrigin = 'comprador' | 'superadmin' | 'inactividad';
export type DeletionStatus = 'pendiente_pago' | 'pagada' | 'eliminada' | 'cancelada';

export class DeletionRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Lo que responden las funciones de la base, dicho para una persona. */
const MENSAJES: Record<string, string> = {
  FALTA_REFERENCIA: 'Escribe la referencia de la transferencia.',
  SOLICITUD_NO_EXISTE: 'La solicitud no existe.',
  SOLICITUD_NO_PENDIENTE: 'Esta devolución ya se había registrado.',
};

const ABIERTAS: DeletionStatus[] = ['pendiente_pago', 'pagada'];

export interface DeletionRequestRow {
  id: string;
  buyerId: string;
  origin: DeletionOrigin;
  status: DeletionStatus;
  requestedAt: string;
  buyerName: string | null;
  buyerEmail: string | null;
  buyerPhone: string | null;
  /** El saldo de hoy, mientras la devolución no se ha registrado. */
  currentBalance: number | null;
  creditAmount: number | null;
  reference: string | null;
  paidAt: string | null;
  paidByName: string | null;
  deletedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

/** La solicitud abierta del comprador, si tiene. */
export async function openDeletionRequest(
  service: SupabaseClient<any>,
  buyerId: string
): Promise<{ id: string; status: DeletionStatus; origin: DeletionOrigin } | null> {
  const { data } = await service
    .from('account_deletion_requests')
    .select('id, status, origin')
    .eq('buyer_id', buyerId)
    .in('status', ABIERTAS)
    .maybeSingle();
  return data ?? null;
}

/**
 * Crea la solicitud, o devuelve la que ya estaba abierta: el cierre por
 * inactividad corre cada día y no debe apilar solicitudes.
 */
export async function createDeletionRequest(
  service: SupabaseClient<any>,
  { buyerId, origin, requestedBy }: { buyerId: string; origin: DeletionOrigin; requestedBy: string | null }
): Promise<{ id: string; created: boolean }> {
  const abierta = await openDeletionRequest(service, buyerId);
  if (abierta) return { id: abierta.id, created: false };

  const { data: perfil } = await service
    .from('profiles')
    .select('full_name, email, phone')
    .eq('id', buyerId)
    .maybeSingle();

  const { data, error } = await service
    .from('account_deletion_requests')
    .insert({
      buyer_id: buyerId,
      origin,
      requested_by: requestedBy,
      buyer_name: perfil?.full_name ?? null,
      buyer_email: perfil?.email ?? null,
      buyer_phone: perfil?.phone ?? null,
    })
    .select('id')
    .single();

  if (error) {
    // Dos peticiones a la vez: la otra ya la creó.
    if (error.code === '23505') {
      const otra = await openDeletionRequest(service, buyerId);
      if (otra) return { id: otra.id, created: false };
    }
    throw new Error(`No se pudo crear la solicitud: ${error.message}`);
  }
  return { id: data.id, created: true };
}

/**
 * Contabilidad registra que ya le devolvió el saldo; la cuenta se suprime ahí
 * mismo. Si la supresión falla (un pedido que entró en medio, por ejemplo), la
 * devolución queda registrada y se reintenta con la misma llamada.
 */
export async function registerCreditRefundAndDelete(
  service: SupabaseClient<any>,
  { requestId, actorId, reference }: { requestId: string; actorId: string; reference: string }
): Promise<{ deleted: boolean; message?: string }> {
  const { data: solicitud } = await service
    .from('account_deletion_requests')
    .select('id, buyer_id, origin, status, buyer_name, buyer_email, credit_amount')
    .eq('id', requestId)
    .maybeSingle();
  if (!solicitud) throw new DeletionRequestError(MENSAJES.SOLICITUD_NO_EXISTE, 404);
  if (solicitud.status === 'eliminada') throw new DeletionRequestError('Esta cuenta ya fue eliminada.', 409);
  if (solicitud.status === 'cancelada') throw new DeletionRequestError('Esta solicitud fue cancelada.', 409);

  let devuelto = Number(solicitud.credit_amount ?? 0);
  if (solicitud.status === 'pendiente_pago') {
    const { data, error } = await service.rpc('registrar_devolucion_de_saldo', {
      p_request: requestId,
      p_by: actorId,
      p_reference: reference,
    });
    if (error) {
      const clave = Object.keys(MENSAJES).find((k) => error.message?.includes(k));
      if (clave) throw new DeletionRequestError(MENSAJES[clave], 409);
      throw new Error(`No se pudo registrar la devolución: ${error.message}`);
    }
    devuelto = Number(data ?? 0);
  }

  // La inactivación que se le puso al pedir la eliminación ya no hace falta:
  // la supresión deja la cuenta sin acceso.
  const resultado = await anonymizeAccount(service, solicitud.buyer_id);
  if ('message' in resultado) {
    return {
      deleted: false,
      message: `La devolución quedó registrada, pero la cuenta no se pudo eliminar: ${resultado.message}`,
    };
  }

  await service
    .from('account_deletion_requests')
    .update({ status: 'eliminada', deleted_at: new Date().toISOString() })
    .eq('id', requestId);

  await afterDeletion(service, {
    buyerId: solicitud.buyer_id,
    origin: solicitud.origin,
    actorId,
    name: solicitud.buyer_name ?? '',
    email: solicitud.buyer_email,
    refunded: devuelto,
  });

  return { deleted: true };
}

/**
 * Lo que va después de suprimir, según quién la pidió: la bitácora y el correo.
 * Lo comparte la supresión sin saldo del comprador.
 */
export async function afterDeletion(
  service: SupabaseClient<any>,
  {
    buyerId,
    origin,
    actorId,
    name,
    email,
    refunded,
  }: { buyerId: string; origin: DeletionOrigin; actorId: string | null; name: string; email: string | null; refunded: number }
): Promise<void> {
  await service.from('admin_user_actions').insert({
    actor_id: actorId,
    target_user_id: buyerId,
    action: origin === 'comprador' ? 'self_deleted' : origin === 'inactividad' ? 'closed_inactive' : 'data_anonymized',
  });

  if (origin === 'inactividad') {
    await service.from('account_inactivity_notices').delete().eq('user_id', buyerId);
  }
  if (!email || email.endsWith('@mercamesa.invalid')) return;
  if (origin === 'inactividad') await rememberClosedEmail(service, email);

  // La confirmación es una cortesía: si no sale, la cuenta igual quedó eliminada.
  await sendEmail({
    to: email,
    subject: origin === 'inactividad' ? 'Cerramos tu cuenta de MercaMesa' : 'Eliminamos tu cuenta de MercaMesa',
    html:
      origin === 'inactividad'
        ? accountClosedEmail(name)
        : accountDeletedEmail(name, refunded > 0 ? formatCOP(refunded) : null),
  }).catch((e) => console.error('account-deletion: no salió la confirmación', buyerId, e));
}

/**
 * No se le pudo devolver (no respondió, se arrepintió): la solicitud se cancela y
 * la cuenta vuelve a quedar activa. El saldo nunca se tocó.
 */
export async function cancelDeletionRequest(
  service: SupabaseClient<any>,
  { requestId, actorId, reason }: { requestId: string; actorId: string | null; reason: string }
): Promise<void> {
  const { data, error } = await service
    .from('account_deletion_requests')
    .update({
      status: 'cancelada',
      cancelled_at: new Date().toISOString(),
      cancelled_by: actorId,
      cancel_reason: reason,
    })
    .eq('id', requestId)
    .eq('status', 'pendiente_pago')
    .select('buyer_id')
    .maybeSingle();

  if (error) throw new Error(`No se pudo cancelar la solicitud: ${error.message}`);
  if (!data) throw new DeletionRequestError('Solo se cancela una solicitud cuya devolución no se ha registrado.', 409);

  await liftSelfDeletionDeactivation(service, data.buyer_id, actorId);
}

/** Quita la inactivación que se puso al pedir la eliminación, y solo esa. */
async function liftSelfDeletionDeactivation(service: SupabaseClient<any>, buyerId: string, actorId: string | null) {
  const { data: levantadas } = await service
    .from('user_deactivations')
    .update({ lifted_at: new Date().toISOString(), lifted_by: actorId })
    .eq('user_id', buyerId)
    .eq('reason', SELF_DELETION_DEACTIVATION_REASON)
    .is('lifted_at', null)
    .select('id');
  if (!levantadas?.length) return;

  const { count } = await service
    .from('user_deactivations')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', buyerId)
    .is('lifted_at', null);
  // Si un administrador la había inactivado por otra razón, sigue inactiva.
  if (!count) await service.from('profiles').update({ is_active: true }).eq('id', buyerId);
}

/**
 * Si volvió a entrar después del aviso de inactividad, la solicitud que abrió el
 * cierre por inactividad ya no aplica.
 */
export async function cancelInactivityDeletion(service: SupabaseClient<any>, buyerId: string): Promise<void> {
  const { error } = await service
    .from('account_deletion_requests')
    .update({
      status: 'cancelada',
      cancelled_at: new Date().toISOString(),
      cancel_reason: 'Volvió a ingresar a su cuenta.',
    })
    .eq('buyer_id', buyerId)
    .eq('origin', 'inactividad')
    .eq('status', 'pendiente_pago');
  if (error) console.error('account-deletion: no se canceló la solicitud por inactividad', error.message);
}

/** Para Contabilidad: las abiertas primero y después las últimas cerradas. */
export async function listDeletionRequests(service: SupabaseClient<any>): Promise<DeletionRequestRow[]> {
  const { data, error } = await service
    .from('account_deletion_requests')
    .select(
      `id, buyer_id, origin, status, requested_at, buyer_name, buyer_email, buyer_phone, credit_amount, reference,
       paid_at, deleted_at, cancelled_at, cancel_reason, pagador:profiles!account_deletion_requests_paid_by_fkey ( full_name )`
    )
    .order('requested_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(`No se pudieron leer las solicitudes: ${error.message}`);

  const filas = data ?? [];
  const saldos = new Map<string, number>();
  await Promise.all(
    filas
      .filter((f: any) => f.status === 'pendiente_pago')
      .map(async (f: any) => {
        const { data: saldo } = await service.rpc('buyer_credit_balance', { p_buyer: f.buyer_id });
        saldos.set(f.id, Number(saldo ?? 0));
      })
  );

  const orden = (s: DeletionStatus) => (ABIERTAS.includes(s) ? 0 : 1);
  return filas
    .map(
      (f: any): DeletionRequestRow => ({
        id: f.id,
        buyerId: f.buyer_id,
        origin: f.origin,
        status: f.status,
        requestedAt: f.requested_at,
        buyerName: f.buyer_name,
        buyerEmail: f.buyer_email,
        buyerPhone: f.buyer_phone,
        currentBalance: saldos.get(f.id) ?? null,
        creditAmount: f.credit_amount === null ? null : Number(f.credit_amount),
        reference: f.reference,
        paidAt: f.paid_at,
        paidByName: f.pagador?.full_name ?? null,
        deletedAt: f.deleted_at,
        cancelledAt: f.cancelled_at,
        cancelReason: f.cancel_reason,
      })
    )
    .sort((a, b) => orden(a.status) - orden(b.status));
}
