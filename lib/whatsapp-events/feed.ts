import type { SupabaseClient } from '@supabase/supabase-js';
import { getBuyerOrder, type BuyerOrderDetail } from '@/lib/orders/buyer-orders';
import { loadStoreParts } from '@/lib/orders/store-queue';
import { storeTeamIds } from '@/lib/notifications/recipients';
import {
  toAviso,
  toHandoffAviso,
  toPickupCodeAviso,
  toStoreNewOrderAviso,
  toStorePayoutAviso,
  type Aviso,
  type BookingCodes,
  type CancelledItems,
  type StorePayoutContext,
} from './build-payload';
import { pickupRecipients, profilesByIds, type PickupRecipient } from './recipients';
import {
  cancelacionView,
  feedWindow,
  handoffSides,
  handoffTargets,
  HANDOFF_AVISOS,
  isNotifiable,
  nextCursor,
  partesParaAvisoDeTienda,
  pickupHandlerRole,
  PICKUP_AVISOS,
  skipReason,
  type CancelacionAviso,
  type EventRow,
  type FeedQuery,
  type Recipient,
} from './rules';

// La salida de bahía lleva el conductor y la placa, no los códigos.
const CON_RESERVA = new Set(['codigo_recogida', 'domicilio_recogido', 'salida_bahia']);
const PARTE_FUERA = ['cancelled', 'returned'];

/** La reserva de cada evento con código: la de su parte o, si es consolidada, la del pedido. */
const bookingKey = (orderId: string, storeOrderId: string | null) => storeOrderId ?? `pedido:${orderId}`;

async function readBookings(service: SupabaseClient<any>, events: EventRow[]): Promise<Map<string, BookingCodes>> {
  const conReserva = events.filter((e) => CON_RESERVA.has(e.event_type));
  const partIds = [...new Set(conReserva.map((e) => e.store_order_id).filter(Boolean))] as string[];
  const orderIds = [...new Set(conReserva.filter((e) => !e.store_order_id).map((e) => e.order_id))];
  const columns = 'order_id, store_order_id, is_active, updated_at, pickup_validation_code, validation_code, driver_name, vehicle_plates';

  const rows: any[] = [];
  for (const [column, ids] of [['store_order_id', partIds], ['order_id', orderIds]] as const) {
    if (ids.length === 0) continue;
    const { data, error } = await service.from('pibox_bookings').select(columns).in(column, ids);
    if (error) throw new Error(`No se pudieron leer las reservas: ${error.message}`);
    rows.push(...(data ?? []));
  }

  // La activa primero y, entre iguales, la más reciente.
  rows.sort((a, b) => Number(b.is_active) - Number(a.is_active) || String(b.updated_at).localeCompare(String(a.updated_at)));
  const byKey = new Map<string, BookingCodes>();
  for (const r of rows) {
    const key = r.store_order_id ?? `pedido:${r.order_id}`;
    if (!byKey.has(key)) byKey.set(key, r as BookingCodes);
  }
  return byKey;
}

/** La devolución de cada `producto_cancelado` (su `status_to`): qué se canceló y cuánto se abonó. */
async function readCancelledItems(service: SupabaseClient<any>, events: EventRow[]): Promise<Map<string, CancelledItems>> {
  const ids = [
    ...new Set(events.filter((e) => e.event_type === 'producto_cancelado' && e.status_to).map((e) => e.status_to as string)),
  ];
  const byId = new Map<string, CancelledItems>();
  if (ids.length === 0) return byId;

  const { data, error } = await service
    .from('order_refunds')
    .select('id, total_amount, order_refund_items ( quantity, order_items ( catalog_name, unit_name ) )')
    .in('id', ids);
  if (error) throw new Error(`No se pudieron leer los productos cancelados: ${error.message}`);

  for (const r of data ?? []) {
    byId.set((r as any).id, {
      productos: ((r as any).order_refund_items ?? []).map((i: any) => ({
        nombre: i.order_items?.catalog_name ?? '',
        cantidad: Number(i.quantity),
        unidad: i.order_items?.unit_name ?? '',
      })),
      saldo_abonado: Number((r as any).total_amount),
    });
  }
  return byId;
}

const ORIGEN_CANCELACION = ['store_cancel', 'buyer_cancel'];
const esCancelacion = (e: EventRow) => e.event_type === 'parte_estado' && e.status_to === 'cancelled';
/** La llave de `cancelacion` de un evento: su parte o, si es del pedido completo, el pedido. */
const cancelKey = (e: Pick<EventRow, 'order_id' | 'store_order_id'>) => e.store_order_id ?? `pedido:${e.order_id}`;

/**
 * Quién canceló, por qué y cuánto se abonó, para cada `parte_estado` con
 * `cancelled`. De una parte: lo de esa parte y su devolución. Del pedido
 * completo (`store_order_id` nulo): lo del pedido y las devoluciones de las
 * partes canceladas en esa misma cancelación (`cancelled_at` desde la del
 * pedido), no las de un comercio cancelado antes, que ya tuvo su aviso.
 */
async function readCancellations(service: SupabaseClient<any>, events: EventRow[]): Promise<Map<string, CancelacionAviso>> {
  const byKey = new Map<string, CancelacionAviso>();
  const cancels = events.filter(esCancelacion);
  if (cancels.length === 0) return byKey;

  const orderIds = [...new Set(cancels.map((e) => e.order_id).filter(Boolean))] as string[];
  const [orders, parts, refunds] = await Promise.all([
    service.from('orders').select('id, cancelled_at, cancel_actor, cancel_reason').in('id', orderIds),
    service
      .from('store_orders')
      .select('id, order_id, status, cancelled_at, cancel_actor, cancel_reason')
      .in('order_id', orderIds),
    service
      .from('order_refunds')
      .select('store_order_id, total_amount')
      .in('order_id', orderIds)
      .in('origin', ORIGEN_CANCELACION),
  ]);
  for (const r of [orders, parts, refunds]) {
    if (r.error) throw new Error(`No se pudieron leer las cancelaciones: ${r.error.message}`);
  }
  const orderById = new Map((orders.data ?? []).map((o: any) => [o.id, o]));
  const partsOf = (orderId: string) => (parts.data ?? []).filter((p: any) => p.order_id === orderId);
  const refundsOf = (partIds: string[]) =>
    (refunds.data ?? []).filter((r: any) => partIds.includes(r.store_order_id)).map((r: any) => r.total_amount);

  for (const ev of cancels) {
    const delPedido = partsOf(ev.order_id as string);
    const estados = delPedido.map((p: any) => ({ status: p.status as string, cancelled_at: p.cancelled_at as string | null }));
    if (ev.store_order_id) {
      const parte = delPedido.find((p: any) => p.id === ev.store_order_id);
      byKey.set(
        cancelKey(ev),
        cancelacionView({
          actor: parte?.cancel_actor,
          reason: parte?.cancel_reason,
          refunds: refundsOf([ev.store_order_id]),
          parts: estados,
          at: parte?.cancelled_at ?? null,
        })
      );
    } else {
      const pedido = orderById.get(ev.order_id as string);
      const desde = pedido?.cancelled_at ? new Date(pedido.cancelled_at).getTime() : null;
      const deEsta = delPedido
        .filter((p: any) => desde !== null && p.cancelled_at && new Date(p.cancelled_at).getTime() >= desde)
        .map((p: any) => p.id as string);
      byKey.set(
        cancelKey(ev),
        cancelacionView({ actor: pedido?.cancel_actor, reason: pedido?.cancel_reason, refunds: refundsOf(deEsta), parts: estados, at: null })
      );
    }
  }
  return byKey;
}

/** Lo marcado como pagado en un clic (`paid_batch`) para un comercio, con los códigos de sus pedidos. */
async function readStorePayout(
  service: SupabaseClient<any>,
  payoutId: string,
  storeId: string,
  batch: string
): Promise<StorePayoutContext> {
  const [{ data: payout }, { data: store }, { data: items, error }] = await Promise.all([
    service.from('payouts').select('consecutive').eq('id', payoutId).maybeSingle(),
    service.from('stores').select('name').eq('id', storeId).maybeSingle(),
    service
      .from('payout_items')
      .select('amount, store_order_id, store_orders ( code ), store_charges ( store_orders ( code ) )')
      .eq('payout_id', payoutId)
      .eq('store_id', storeId)
      .eq('paid_batch', batch),
  ]);
  if (error) throw new Error(`No se pudo leer el pago al comercio: ${error.message}`);
  const filas = (items ?? []) as any[];
  return {
    consecutive: payout?.consecutive ?? null,
    tienda: store?.name ?? '',
    ordenes: filas
      .filter((i) => i.store_order_id)
      .map((i) => ({ codigo: i.store_orders?.code ?? null, valor: Number(i.amount) })),
    descuentos: filas
      .filter((i) => !i.store_order_id)
      .map((i) => ({ codigo: i.store_charges?.store_orders?.code ?? null, valor: Number(i.amount) })),
  };
}

/**
 * Lo que Meteor consulta cada cierto tiempo: los avisos nuevos desde su cursor.
 *
 * Un evento que no se avisa (teléfono sin verificar, avisos apagados, un estado
 * intermedio de un pedido de varias tiendas) no sale, pero el cursor igual pasa
 * por encima: no tiene sentido volver a leerlo.
 *
 * El código de recogida sale como un aviso por cada persona que entrega el
 * paquete (`pickupHandlerRole`). El pago aprobado (`pedido_confirmado`) sale al
 * comprador y, además, a cada persona del equipo de cada tienda del pedido
 * (`pedido_nuevo_tienda`). Los de traspaso, a las personas que decide
 * `handoffTargets`. El resto, uno al comprador.
 */
export async function readFeed(
  service: SupabaseClient<any>,
  { desde, limite }: FeedQuery,
  now = new Date()
): Promise<{ avisos: Aviso[]; siguiente: number }> {
  const { desdeFecha, hasta } = feedWindow(desde, now);

  let query = service
    .from('whatsapp_events')
    .select('seq, id, event_type, order_id, store_order_id, payout_id, store_id, status_to, created_at')
    .gt('seq', desde)
    .lte('created_at', hasta)
    .order('seq', { ascending: true })
    .limit(limite);
  if (desdeFecha) query = query.gte('created_at', desdeFecha);

  const { data, error } = await query;
  if (error) throw new Error(`No se pudieron leer los avisos: ${error.message}`);
  const events = (data ?? []) as EventRow[];
  if (events.length === 0) return { avisos: [], siguiente: desde };

  const orderIds = [...new Set(events.map((e) => e.order_id).filter(Boolean))] as string[];
  const partIds = [...new Set(events.map((e) => e.store_order_id).filter(Boolean))] as string[];

  const { data: orders, error: ordersError } = await service
    .from('orders')
    .select('id, code, buyer_id, fulfillment, runner_required, logistics_required, logistics_dispatched_by')
    .in('id', orderIds);
  if (ordersError) throw new Error(`No se pudieron leer los pedidos: ${ordersError.message}`);
  const orderById = new Map((orders ?? []).map((o: any) => [o.id, o]));

  const buyerIds = [...new Set((orders ?? []).map((o: any) => o.buyer_id))];
  const { data: buyers, error: buyersError } = await service
    .from('profiles')
    .select('id, full_name, phone, phone_verified_at, whatsapp_notifications, is_active')
    .in('id', buyerIds);
  if (buyersError) throw new Error(`No se pudieron leer los compradores: ${buyersError.message}`);
  const buyerById = new Map((buyers ?? []).map((b: any) => [b.id, b as Recipient]));

  // Las partes de los avisos y, para el código de recogida y la salida de bahía, todas las del pedido.
  const pickupOrderIds = [
    ...new Set(
      events.filter((e) => PICKUP_AVISOS.has(e.event_type) || e.event_type === 'salida_bahia').map((e) => e.order_id)
    ),
  ];
  const partsFilter = [
    partIds.length ? `id.in.(${partIds.join(',')})` : null,
    pickupOrderIds.length ? `order_id.in.(${pickupOrderIds.join(',')})` : null,
  ].filter(Boolean);
  const { data: parts, error: partsError } = partsFilter.length
    ? await service.from('store_orders').select('id, order_id, code, store_id, status, collected_by, bay_received_by, bay_observation, stores ( name )').or(partsFilter.join(','))
    : { data: [], error: null };
  if (partsError) throw new Error(`No se pudieron leer las partes: ${partsError.message}`);
  const partById = new Map((parts ?? []).map((p: any) => [p.id, p]));
  const partCodeById = new Map((parts ?? []).map((p: any) => [p.id, p.code as string]));

  const bookings = await readBookings(service, events);
  const cancelledItems = await readCancelledItems(service, events);
  const cancellations = await readCancellations(service, events);

  // El pedido nuevo para las tiendas: las partes de los pedidos recién pagados y su equipo.
  const confirmedOrderIds = [...new Set(events.filter((e) => e.event_type === 'pedido_confirmado').map((e) => e.order_id))];
  const storeParts = partesParaAvisoDeTienda(await loadStoreParts(service, confirmedOrderIds));
  const teams = new Map<string, Promise<PickupRecipient[]>>();
  const teamOf = (orderId: string, storeId: string) => {
    if (!teams.has(storeId)) teams.set(storeId, pickupRecipients(service, 'tendero', orderId, [storeId]));
    return teams.get(storeId)!;
  };

  const teamIds = new Map<string, Promise<string[]>>();
  const teamIdsOf = (storeId: string) => {
    if (!teamIds.has(storeId)) teamIds.set(storeId, storeTeamIds(service, storeId));
    return teamIds.get(storeId)!;
  };

  // Un pedido con varios avisos en la misma página se lee una sola vez.
  const details = new Map<string, Promise<BuyerOrderDetail | null>>();
  const avisos: Aviso[] = [];

  for (const ev of events) {
    if (ev.event_type === 'pago_al_comercio') {
      if (!ev.payout_id || !ev.store_id || !ev.status_to) continue;
      const ctx = await readStorePayout(service, ev.payout_id, ev.store_id, ev.status_to);
      const team = await profilesByIds(service, await teamIdsOf(ev.store_id));
      for (const r of team.values()) {
        if (!skipReason(r)) avisos.push(toStorePayoutAviso(ev, r, ctx));
      }
      continue;
    }

    const order = ev.order_id ? orderById.get(ev.order_id) : null;
    if (!order) continue;

    if (PICKUP_AVISOS.has(ev.event_type)) {
      const booking = bookings.get(bookingKey(ev.order_id, ev.store_order_id));
      if (!booking?.pickup_validation_code) continue;

      const part = ev.store_order_id ? partById.get(ev.store_order_id) : null;
      const orderParts = part
        ? [part]
        : (parts ?? []).filter((p: any) => p.order_id === order.id && !PARTE_FUERA.includes(p.status));
      const rol = pickupHandlerRole(order.fulfillment, {
        runnerRequired: !!order.runner_required,
        logisticsRequired: !!order.logistics_required,
      });
      const recipients = await pickupRecipients(
        service,
        rol,
        order.id,
        orderParts.map((p: any) => p.store_id)
      );
      const ctx = {
        orderCode: order.code,
        part: part ? { codigo: part.code, tienda: part.stores?.name ?? '' } : null,
        tiendas: orderParts.map((p: any) => p.stores?.name ?? '').filter(Boolean),
        booking,
      };
      for (const r of recipients) {
        if (!skipReason(r)) avisos.push(toPickupCodeAviso(ev, r, ctx));
      }
      continue;
    }

    if (HANDOFF_AVISOS.has(ev.event_type)) {
      const part = ev.store_order_id ? partById.get(ev.store_order_id) : null;
      const facts = {
        buyerId: order.buyer_id,
        storeTeam: part ? await teamIdsOf(part.store_id) : [],
        collectedBy: part?.collected_by ?? null,
        bayReceivedBy: part?.bay_received_by ?? null,
        dispatchedBy: order.logistics_dispatched_by ?? null,
      };
      const targets = handoffTargets(ev, facts);
      const profiles = await profilesByIds(service, [
        ...targets.map((t) => t.userId),
        facts.collectedBy ?? '',
        facts.bayReceivedBy ?? '',
      ]);
      const tienda = part?.stores?.name ?? '';
      const nombreDe = (id: string | null) => (id ? profiles.get(id)?.full_name ?? '' : '');
      const lados = handoffSides(ev.status_to, !!facts.collectedBy);
      const nombrePorRol = (rol: string) =>
        rol === 'tendero' ? tienda : rol === 'patinador' ? nombreDe(facts.collectedBy) : nombreDe(facts.bayReceivedBy);
      const booking = bookings.get(bookingKey(ev.order_id, null)) ?? null;
      const ctx = {
        orderCode: order.code,
        part: part ? { codigo: part.code, tienda } : null,
        traspaso: {
          momento: lados.momento,
          entrega: { rol: lados.entrega, nombre: nombrePorRol(lados.entrega) },
          recibe: { rol: lados.recibe, nombre: nombrePorRol(lados.recibe) },
        },
        salida: {
          tiendas: (parts ?? [])
            .filter((p: any) => p.order_id === order.id && !PARTE_FUERA.includes(p.status))
            .map((p: any) => p.stores?.name ?? '')
            .filter(Boolean),
          conductor: booking?.driver_name ?? null,
          placa: booking?.vehicle_plates ?? null,
        },
        observacion: part?.bay_observation ?? null,
      };
      for (const t of targets) {
        const r = profiles.get(t.userId) ?? null;
        if (!skipReason(r)) avisos.push(toHandoffAviso(ev, r!, t.rol, ctx));
      }
      continue;
    }

    if (ev.event_type === 'pedido_confirmado') {
      for (const parte of storeParts.filter((p) => p.orderId === order.id)) {
        for (const r of await teamOf(order.id, parte.storeId)) {
          if (!skipReason(r)) avisos.push(toStoreNewOrderAviso(ev, r, parte));
        }
      }
    }

    const recipient = buyerById.get(order.buyer_id) ?? null;
    if (skipReason(recipient) || !isNotifiable(ev, order.fulfillment)) continue;

    if (!details.has(order.id)) details.set(order.id, getBuyerOrder(service, order.buyer_id, order.code));
    const detail = await details.get(order.id)!;
    if (!detail) continue;

    avisos.push(
      toAviso(
        ev,
        detail,
        recipient!,
        ev.store_order_id ? partCodeById.get(ev.store_order_id) ?? null : null,
        bookings.get(bookingKey(ev.order_id, ev.store_order_id)) ?? null,
        ev.status_to ? cancelledItems.get(ev.status_to) ?? null : null,
        esCancelacion(ev) ? cancellations.get(cancelKey(ev)) ?? null : null
      )
    );
  }

  return { avisos, siguiente: nextCursor(desde, events) };
}
