import type { SupabaseClient } from '@supabase/supabase-js';
import { cancelBooking, getBooking } from '@/lib/pibox/services/booking.service';
import { PIBOX_SIMULATED_PREFIX } from '@/lib/pibox/client';
import { persistBookingSnapshot, type BookingOwner } from '@/lib/pibox/services/sync.service';
import { requestDeliveryForStoreOrder } from '@/lib/pibox/request-delivery';
import { requestCourierIfReady } from '@/lib/orders/consolidated-order';
import { quoteOrderDelivery, quotePiboxDelivery } from '@/lib/pricing/delivery-quote';
import { loadDeliveryAddressSnapshot } from '@/lib/orders/create-order';
import { activeBookingOfPart } from '@/lib/orders/part-booking';
import { createNotification } from '@/lib/notifications/create-notification';
import { activeAdminIds, storeTeamIds } from '@/lib/notifications/recipients';
import { formatCOP } from '@/lib/utils/format';
import { loadAddressChangeWindow } from './address-change-settings';
import {
  diferenciaDeDomicilio,
  domicilioVigente,
  estadoDomiciliario,
  pedidoAdmiteCambio,
  puedeCambiarDireccion,
  reservaACancelar,
  type DecisionCambio,
  type Diferencia,
  type ReservaActual,
} from './address-change-rules';

/**
 * Cambiar la dirección de entrega de un pedido ya pagado.
 *
 * Pibox no edita reservas: si ya hay un mensajero pedido (y nadie lo aceptó),
 * se cancela esa reserva y se pide otra a la dirección nueva. La compra no se
 * cancela. Las reglas puras están en `address-change-rules.ts`.
 *
 * - Diferencia > 0: el cambio queda `pendiente_pago` y se paga por ZonaPagos
 *   (`zonapagos-inicio` con `cambioId`). El trigger del pago lo pasa a
 *   `por_aplicar` y lo aplica la página del estado del pago o, de respaldo,
 *   `/api/pibox/sync`.
 * - Diferencia ≤ 0: se aplica de una vez; lo que sobra vuelve como saldo.
 *
 * Todo con el cliente de servicio: `order_address_changes` no tiene políticas y
 * quien llama ya comprobó que el pedido es del comprador.
 */

export class AddressChangeError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const ORDER_SELECT =
  'id, code, buyer_id, payment_status, paid_at, delivery_address_id, delivery_fee, delivery_mode, fulfillment, subtotal, store_orders ( id, store_id, status, code, created_at )';

interface Parte {
  id: string;
  store_id: string;
  status: string;
  code: string;
}

interface Pedido {
  id: string;
  code: string;
  buyer_id: string;
  payment_status: string;
  paid_at: string | null;
  delivery_address_id: string | null;
  delivery_fee: number;
  delivery_mode: string;
  fulfillment: string | null;
  subtotal: number;
  partes: Parte[];
}

interface ReservaViva {
  owner: BookingOwner;
  booking: ReservaActual;
}

const PARTE_CERRADA = ['cancelled', 'returned'];

async function cargarPedido(service: SupabaseClient<any>, orderId: string): Promise<Pedido> {
  const { data, error } = await service.from('orders').select(ORDER_SELECT).eq('id', orderId).maybeSingle();
  if (error) throw new Error(`No se pudo cargar el pedido: ${error.message}`);
  if (!data) throw new AddressChangeError('El pedido no existe.', 404);
  const partes = ((data as any).store_orders ?? [])
    .slice()
    .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)));
  return { ...(data as any), partes };
}

/** Las reservas vigentes del pedido: una por parte, o una sola si es de varias tiendas. */
async function reservasVivas(service: SupabaseClient<any>, pedido: Pedido): Promise<ReservaViva[]> {
  const vivas = pedido.partes.filter((p) => !PARTE_CERRADA.includes(p.status));
  const partes = pedido.fulfillment === 'consolidated' ? vivas.slice(0, 1) : vivas;
  const reservas: ReservaViva[] = [];
  for (const parte of partes) {
    const r = await activeBookingOfPart(service, { id: parte.id, order_id: pedido.id, fulfillment: pedido.fulfillment });
    if (r) reservas.push({ owner: r.owner, booking: r.booking as ReservaActual });
  }
  return reservas;
}

/** La reserva que decide: una con conductor, si hay alguna; si no, la primera. */
function reservaQueDecide(reservas: ReservaViva[]): ReservaActual | null {
  return (
    reservas.find((r) => estadoDomiciliario(r.booking) === 'con_conductor')?.booking ?? reservas[0]?.booking ?? null
  );
}

function paraReglas(pedido: Pedido) {
  return {
    paymentStatus: pedido.payment_status,
    paidAt: pedido.paid_at,
    deliveryAddressId: pedido.delivery_address_id,
    partStatuses: pedido.partes.map((p) => p.status),
  };
}

async function domicilioActual(service: SupabaseClient<any>, pedido: Pedido): Promise<number> {
  const { data } = await service
    .from('order_address_changes')
    .select('new_fee, applied_at')
    .eq('order_id', pedido.id)
    .eq('status', 'aplicado');
  return domicilioVigente(Number(pedido.delivery_fee), (data ?? []) as any);
}

function asegurarDueño(pedido: Pedido, buyerId: string) {
  if (pedido.buyer_id !== buyerId) throw new AddressChangeError('El pedido no existe.', 404);
}

export interface EstadoCambioDireccion {
  decision: DecisionCambio;
  domicilioActual: number;
  direccionActualId: string | null;
  /** Un cambio esperando el pago de la diferencia. */
  pendiente: { id: string; diferencia: number; toAddressId: string } | null;
}

/** Si el comprador puede cambiar la dirección ahora, y lo que haya pendiente. */
export async function addressChangeStatus(
  service: SupabaseClient<any>,
  orderId: string,
  buyerId: string,
  ahora = new Date()
): Promise<EstadoCambioDireccion> {
  const pedido = await cargarPedido(service, orderId);
  asegurarDueño(pedido, buyerId);

  const [ventanaMin, reservas, actual, { data: pendiente }] = await Promise.all([
    loadAddressChangeWindow(service),
    reservasVivas(service, pedido),
    domicilioActual(service, pedido),
    service
      .from('order_address_changes')
      .select('id, difference, to_address_id')
      .eq('order_id', orderId)
      .eq('status', 'pendiente_pago')
      .maybeSingle(),
  ]);

  return {
    decision: puedeCambiarDireccion({ pedido: paraReglas(pedido), reserva: reservaQueDecide(reservas), ventanaMin, ahora }),
    domicilioActual: actual,
    direccionActualId: pedido.delivery_address_id,
    pendiente: pendiente
      ? { id: pendiente.id, diferencia: Number(pendiente.difference), toAddressId: pendiente.to_address_id }
      : null,
  };
}

export interface CotizacionCambio {
  domicilioActual: number;
  domicilioNuevo: number;
  diferencia: Diferencia;
  segundosRestantes: number;
  /** Hay un mensajero buscando conductor: se cancela y se pide otro. */
  buscandoDomiciliario: boolean;
}

/** Cotiza el domicilio a la dirección nueva. Siempre en el servidor. */
export async function quoteAddressChange(
  service: SupabaseClient<any>,
  orderId: string,
  buyerId: string,
  addressId: string
): Promise<CotizacionCambio> {
  const estado = await addressChangeStatus(service, orderId, buyerId);
  if ('mensaje' in estado.decision) throw new AddressChangeError(estado.decision.mensaje, 409);
  if (addressId === estado.direccionActualId) {
    throw new AddressChangeError('Esa ya es la dirección de entrega del pedido.');
  }

  const pedido = await cargarPedido(service, orderId);
  const storeId = pedido.partes.find((p) => !PARTE_CERRADA.includes(p.status))?.store_id ?? pedido.partes[0]?.store_id;
  if (!storeId) throw new AddressChangeError('El pedido no tiene comercios.');
  const input = { storeId, deliveryAddressId: addressId, buyerId, subtotal: Number(pedido.subtotal) };

  let nuevo: number;
  if (pedido.delivery_mode === 'store') {
    // Tarifa fija del comercio: solo se comprueba que la dirección sea de su ciudad.
    await quoteOrderDelivery(service, input);
    nuevo = estado.domicilioActual;
  } else {
    nuevo = (await quotePiboxDelivery(service, input)).fee;
  }

  return {
    domicilioActual: estado.domicilioActual,
    domicilioNuevo: nuevo,
    diferencia: diferenciaDeDomicilio(estado.domicilioActual, nuevo),
    segundosRestantes: estado.decision.segundosRestantes,
    buscandoDomiciliario: estado.decision.domiciliario === 'buscando',
  };
}

export type ResultadoCambio =
  | { estado: 'pendiente_pago'; cambioId: string; monto: number }
  | { estado: 'aplicado'; cambioId: string; saldo: number; aviso: string | null }
  | { estado: 'rechazado'; cambioId: string; saldo: number; mensaje: string }
  | { estado: 'vencido'; cambioId: string };

/**
 * Pide el cambio. Con diferencia a pagar queda esperando el pago; si no, se
 * aplica ya.
 */
export async function createAddressChange(
  service: SupabaseClient<any>,
  orderId: string,
  buyerId: string,
  addressId: string
): Promise<ResultadoCambio> {
  const cotizacion = await quoteAddressChange(service, orderId, buyerId, addressId);
  const snapshot = await loadDeliveryAddressSnapshot(service, addressId, buyerId).catch((e: Error) => {
    throw new AddressChangeError(e.message);
  });
  const pedido = await cargarPedido(service, orderId);

  // Uno solo esperando pago por pedido: el nuevo reemplaza al anterior.
  await service
    .from('order_address_changes')
    .update({ status: 'vencido', status_note: 'Lo reemplazó otro cambio de dirección.' })
    .eq('order_id', orderId)
    .eq('status', 'pendiente_pago');

  const diferencia = cotizacion.domicilioNuevo - cotizacion.domicilioActual;
  const { data: cambio, error } = await service
    .from('order_address_changes')
    .insert({
      order_id: orderId,
      buyer_id: buyerId,
      from_address_id: pedido.delivery_address_id,
      to_address_id: addressId,
      to_address_snapshot: snapshot,
      old_fee: cotizacion.domicilioActual,
      new_fee: cotizacion.domicilioNuevo,
      difference: diferencia,
      status: diferencia > 0 ? 'pendiente_pago' : 'por_aplicar',
      created_by: buyerId,
    })
    .select('id')
    .single();
  if (error || !cambio) throw new Error(`No se pudo guardar el cambio de dirección: ${error?.message}`);

  if (diferencia > 0) return { estado: 'pendiente_pago', cambioId: cambio.id, monto: diferencia };
  return applyAddressChange(service, cambio.id, buyerId);
}

/**
 * Aplica un cambio ya pagado (o sin nada que pagar).
 *
 * No mira la ventana: quien pidió a tiempo no pierde por lo que tarde la
 * pasarela. Sí vuelve a mirar el pedido y, en Pibox, la reserva en vivo: si un
 * conductor la aceptó entretanto, no se cambia y lo pagado vuelve como saldo.
 *
 * Primero resuelve en la base (`resolver_cambio_de_direccion`, con bloqueo) y
 * después toca Pibox: así, si la página y la tarea programada lo aplican a la
 * vez, solo una cancela y pide el mensajero.
 */
export async function applyAddressChange(
  service: SupabaseClient<any>,
  changeId: string,
  actorId: string | null
): Promise<ResultadoCambio> {
  const { data: cambio, error } = await service
    .from('order_address_changes')
    .select('id, order_id, buyer_id, difference, status, status_note, created_at')
    .eq('id', changeId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el cambio de dirección: ${error.message}`);
  if (!cambio) throw new AddressChangeError('El cambio de dirección no existe.', 404);

  const yaResuelto = await resultadoGuardado(service, cambio);
  if (yaResuelto) return yaResuelto;

  const pedido = await cargarPedido(service, cambio.order_id);
  const reservas = await reservasVivas(service, pedido);
  const enVivo = await reservasEnVivo(reservas);

  // ¿Sigue siendo el último cambio pedido? Uno viejo que se pagó tarde no pisa al nuevo.
  const { data: ultimo } = await service
    .from('order_address_changes')
    .select('id')
    .eq('order_id', pedido.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  let motivoRechazo: string | null = null;
  if (ultimo && ultimo.id !== changeId) {
    motivoRechazo = 'Pediste otro cambio de dirección después de este.';
  } else {
    const decision = pedidoAdmiteCambio(paraReglas(pedido), reservaQueDecide(enVivo));
    if ('mensaje' in decision) motivoRechazo = decision.mensaje;
  }

  const resultado = motivoRechazo ? 'rechazado' : 'aplicado';
  const { data: rpc, error: rpcError } = await service.rpc('resolver_cambio_de_direccion', {
    p_change: changeId,
    p_resultado: resultado,
    p_nota: motivoRechazo ?? '',
    p_actor: actorId ?? cambio.buyer_id,
  });
  if (rpcError) throw new Error(`No se pudo resolver el cambio de dirección: ${rpcError.message}`);

  // Otra llamada lo resolvió primero: ella se encargó de Pibox.
  if (String(rpc).startsWith('ya_')) return (await resultadoGuardado(service, cambio, true))!;

  const saldo = resultado === 'aplicado' ? Math.max(-Number(cambio.difference), 0) : Math.max(Number(cambio.difference), 0);
  if (resultado === 'rechazado') {
    await notificarRechazo(pedido, saldo, motivoRechazo!);
    return { estado: 'rechazado', cambioId: changeId, saldo, mensaje: motivoRechazo! };
  }

  const { aviso, movido } = await moverDomiciliario(service, pedido, enVivo, actorId);
  await dejarNota(service, pedido, movido, aviso);
  await notificarCambio(service, pedido, aviso);
  return { estado: 'aplicado', cambioId: changeId, saldo, aviso };
}

/** El resultado de un cambio que ya no está por aplicar, o null si falta aplicarlo. */
async function resultadoGuardado(
  service: SupabaseClient<any>,
  cambio: { id: string; difference: number; status: string; status_note: string | null },
  releer = false
): Promise<ResultadoCambio | null> {
  let { status, status_note } = cambio;
  if (releer) {
    const { data } = await service.from('order_address_changes').select('status, status_note').eq('id', cambio.id).single();
    status = data!.status;
    status_note = data!.status_note;
  }
  const dif = Number(cambio.difference);
  switch (status) {
    case 'pendiente_pago':
      return { estado: 'pendiente_pago', cambioId: cambio.id, monto: dif };
    case 'vencido':
      return { estado: 'vencido', cambioId: cambio.id };
    case 'aplicado':
      return { estado: 'aplicado', cambioId: cambio.id, saldo: Math.max(-dif, 0), aviso: null };
    case 'rechazado':
      return { estado: 'rechazado', cambioId: cambio.id, saldo: Math.max(dif, 0), mensaje: status_note ?? '' };
    default:
      return null;
  }
}

/** Las reservas consultadas en Pibox ahora mismo: lo guardado puede estar atrasado. */
async function reservasEnVivo(reservas: ReservaViva[]): Promise<ReservaViva[]> {
  const out: ReservaViva[] = [];
  for (const r of reservas) {
    // Una simulada (local) siempre respondería «buscando»: vale lo que dejó `pnpm local:pibox`.
    if (r.booking.booking_id.startsWith(PIBOX_SIMULATED_PREFIX)) {
      out.push(r);
      continue;
    }
    try {
      const b = await getBooking(reservaACancelar(r.booking));
      out.push({
        owner: r.owner,
        booking: {
          booking_id: r.booking.booking_id,
          relaunched_to_booking_id: b.relaunched_to_id ?? r.booking.relaunched_to_booking_id,
          status_cd: b.status_cd ?? r.booking.status_cd,
        },
      });
    } catch (e) {
      // Sin respuesta de Pibox se usa lo guardado (el webhook lo mantiene al día).
      console.error('No se pudo consultar la reserva en Pibox al cambiar la dirección:', e);
      out.push(r);
    }
  }
  return out;
}

/**
 * Cancela la reserva que buscaba conductor y pide otra a la dirección nueva.
 * `movido`: se canceló alguna reserva. `aviso`: lo que falló, para el historial y el admin.
 */
async function moverDomiciliario(
  service: SupabaseClient<any>,
  pedido: Pedido,
  reservas: ReservaViva[],
  actorId: string | null
): Promise<{ movido: boolean; aviso: string | null }> {
  const buscando = reservas.filter((r) => estadoDomiciliario(r.booking) === 'buscando');
  const fallas: string[] = [];

  for (const r of buscando) {
    try {
      const cancelada = await cancelBooking(reservaACancelar(r.booking));
      await persistBookingSnapshot(r.owner, cancelada);
    } catch (e) {
      console.error('No se pudo cancelar el domiciliario al cambiar la dirección:', e);
      fallas.push('No se pudo cancelar el domiciliario en Pibox: sigue yendo a la dirección anterior. Hay que cancelarlo y pedir otro.');
      continue;
    }

    try {
      if ('orderId' in r.owner) {
        const { error } = await requestCourierIfReady(service, pedido.id, null, actorId);
        if (error) fallas.push(error);
      } else {
        await requestDeliveryForStoreOrder(service, r.owner.storeOrderId, actorId ?? pedido.buyer_id);
      }
    } catch (e) {
      console.error('No se pudo pedir el domiciliario a la dirección nueva:', e);
      fallas.push(
        `No se pudo pedir el domiciliario a la dirección nueva: ${e instanceof Error ? e.message : 'error desconocido'}. Hay que pedirlo de nuevo.`
      );
    }
  }
  return { movido: buscando.length > 0, aviso: fallas.length > 0 ? fallas.join(' ') : null };
}

async function dejarNota(service: SupabaseClient<any>, pedido: Pedido, movido: boolean, aviso: string | null) {
  const vivas = pedido.partes.filter((p) => !PARTE_CERRADA.includes(p.status));
  if (vivas.length === 0) return;
  await service.from('store_order_status_history').insert(
    vivas.map((p) => ({
      store_order_id: p.id,
      status: p.status,
      notes: `El comprador cambió la dirección de entrega.${
        movido && !aviso ? ' Se canceló el domiciliario que se buscaba y se pidió otro a la dirección nueva.' : ''
      }${aviso ? ` ${aviso}` : ''}`,
      changed_by: pedido.buyer_id,
    }))
  );
}

async function notificarCambio(service: SupabaseClient<any>, pedido: Pedido, aviso: string | null) {
  const vivas = pedido.partes.filter((p) => !PARTE_CERRADA.includes(p.status));
  const equipo = (await Promise.all(vivas.map((p) => storeTeamIds(service, p.store_id)))).flat();
  await createNotification({
    type: 'order_address_changed',
    title: 'Cambió la dirección de entrega',
    message: `El comprador cambió la dirección de entrega del pedido ${pedido.code}.`,
    entityType: 'order',
    entityId: pedido.id,
    createdBy: pedido.buyer_id,
    recipientUserIds: equipo,
  });
  if (aviso) {
    await createNotification({
      type: 'order_address_changed',
      title: 'Revisar el domiciliario de un pedido',
      message: `Pedido ${pedido.code}: ${aviso}`,
      entityType: 'order',
      entityId: pedido.id,
      recipientUserIds: await activeAdminIds(service),
    });
  }
}

async function notificarRechazo(pedido: Pedido, saldo: number, motivo: string) {
  await createNotification({
    type: 'order_address_change_rejected',
    title: 'No se pudo cambiar la dirección',
    message: `No pudimos cambiar la dirección del pedido ${pedido.code}. ${motivo}${
      saldo > 0 ? ` Te abonamos ${formatCOP(saldo)} como saldo a favor.` : ''
    }`,
    entityType: 'order',
    entityId: pedido.id,
    recipientUserIds: [pedido.buyer_id],
  });
}

/** Minutos que espera un cambio sin pagar antes de vencerse. */
const VENCE_SIN_PAGO_MIN = 30;

/**
 * Para la tarea programada: vence los cambios que nunca se pagaron y aplica los
 * pagados que nadie aplicó (el comprador cerró la pestaña al volver de la pasarela).
 */
export async function settlePendingAddressChanges(service: SupabaseClient<any>) {
  const limite = new Date(Date.now() - VENCE_SIN_PAGO_MIN * 60_000).toISOString();
  const { data: vencidos } = await service
    .from('order_address_changes')
    .update({ status: 'vencido', status_note: 'No se pagó la diferencia.' })
    .eq('status', 'pendiente_pago')
    .lt('created_at', limite)
    .select('id');

  const { data: porAplicar } = await service.from('order_address_changes').select('id').eq('status', 'por_aplicar');
  let aplicados = 0;
  for (const c of porAplicar ?? []) {
    try {
      await applyAddressChange(service, c.id, null);
      aplicados++;
    } catch (e) {
      console.error(`No se pudo aplicar el cambio de dirección ${c.id}:`, e);
    }
  }
  return { vencidos: vencidos?.length ?? 0, aplicados };
}
