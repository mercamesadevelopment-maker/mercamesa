import type { SupabaseClient } from '@supabase/supabase-js';
import { computeCancellationRefund, type RefundLine } from '@/lib/pqrs/refund-amount';
import { createNotification } from '@/lib/notifications/create-notification';
import { storeTeamIds } from '@/lib/notifications/recipients';
import { notifyMarketplaceStaffOfOrder } from '@/lib/marketplace-staff/notify';
import { cancelBooking } from '@/lib/pibox/services/booking.service';
import { persistBookingSnapshot } from '@/lib/pibox/services/sync.service';
import { requestCourierIfReady } from './consolidated-order';
import {
  BUYER_CANCELABLE_PART_STATUSES,
  CANCELABLE_PART_STATUSES,
  MIN_CANCEL_REASON,
  POR_WHATSAPP,
  buyerCancelNotice,
  cancelHistoryNote,
  cancelRefundOrigin,
  remainingQuantity,
  storeCancelNotice,
  type CancelActor,
} from './cancel-part-rules';
import { activeBookingOfPart } from './part-booking';
import { decideCourierOnCancel } from './revert-courier';

/**
 * Un comercio no puede cumplir su parte de un pedido ya pagado.
 *
 * La parte se cancela y al comprador se le abona como saldo a favor lo que pagó
 * por esos productos, con sus comisiones. En un pedido de varios comercios el
 * resto sigue. Si era la última parte que quedaba —siempre, en un pedido de un
 * solo comercio— se devuelve todo lo que falte del pedido, con domicilio, y el
 * pedido queda cancelado.
 *
 * Lo que ya se devolvió antes de alguna línea (una línea cancelada, un caso) no
 * se vuelve a devolver: las líneas entran con lo que les queda.
 *
 * El comercio no recibe un descuento por esto: esa parte nunca se le va a pagar
 * (una parte cancelada no entra a dispersión), así que no hay de dónde restar.
 *
 * Si el pedido ya no sale y hay un domiciliario pedido, primero se cancela en
 * Pibox; si el conductor ya tiene el paquete, no se deja cancelar.
 */

export class CancelPartError extends Error {
  readonly status: number;

  constructor(message: string, status = 409) {
    super(message);
    this.name = 'CancelPartError';
    this.status = status;
  }
}

/** Estados en los que una parte ya no cuenta para el pedido. */
const FUERA = ['cancelled', 'returned'];

export interface CancelPartResult {
  /** Lo abonado al comprador como saldo a favor. */
  refunded: number;
  /** No quedó ninguna parte en pie: el pedido entero se canceló. */
  orderCancelled: boolean;
}

export async function cancelStorePart(
  service: SupabaseClient<any>,
  params: {
    storeOrderId: string;
    actorId: string;
    reason: string;
    /** Quién cancela: el comercio (por defecto), el comprador o MercaMesa. */
    by?: CancelActor;
    /**
     * La parte se cancela dentro de una cancelación del pedido completo: no
     * genera aviso propio para Meteor, sale uno solo del pedido (`cancelOrder`).
     */
    groupedAviso?: boolean;
    /** Por dónde llegó. Va solo en la nota del historial, no en el motivo que lee el comprador. */
    via?: 'whatsapp';
  }
): Promise<CancelPartResult> {
  const by: CancelActor = params.by ?? 'store';
  const reason = params.reason.trim();
  // Al comprador no se le exige motivo: es su pedido. Al comercio y a MercaMesa
  // sí, porque lo lee el comprador.
  if (by !== 'buyer' && reason.length < MIN_CANCEL_REASON) {
    throw new CancelPartError(
      `Cuéntale al comprador por qué no puedes cumplir (mínimo ${MIN_CANCEL_REASON} caracteres).`,
      400
    );
  }

  const { data: parte } = await service
    .from('store_orders')
    .select(
      `id, code, status, store_id, order_id, collected_at, bay_received_at, stores ( name ),
       orders (
         id, code, buyer_id, payment_status, fulfillment, bay_ready_at, status,
         subtotal, total, delivery_fee, service_commission_amount, messages_amount, platform_commission_amount,
         store_orders ( id, status ),
         order_items ( id, quantity, unit_price, store_products ( store_id ), order_refund_items ( quantity ) )
       )`
    )
    .eq('id', params.storeOrderId)
    .maybeSingle();

  if (!parte) throw new CancelPartError('No encontramos ese pedido.', 404);

  const order = (parte as any).orders;
  const storeName = (parte as any).stores?.name ?? 'El comercio';

  if (order.payment_status !== 'approved' || !order.buyer_id) {
    throw new CancelPartError('Este pedido no está pagado: no hay nada que devolver.');
  }

  const otrasEnPie = (order.store_orders ?? []).filter(
    (so: any) => so.id !== parte.id && !FUERA.includes(so.status)
  );
  const lastActivePart = otrasEnPie.length === 0;

  // El comprador solo cancela antes de que el comercio empiece a empacar.
  const estadosCancelables: string[] =
    by === 'buyer' ? [...BUYER_CANCELABLE_PART_STATUSES] : [...CANCELABLE_PART_STATUSES];

  const yaCancelada = parte.status === 'cancelled';
  if (!yaCancelada) {
    if (order.bay_ready_at || (parte as any).collected_at || (parte as any).bay_received_at) {
      throw new CancelPartError(
        by === 'store'
          ? 'Tu parte ya salió del comercio: se la entregaste al patinador o a la bahía.'
          : 'Esta parte ya salió del comercio: ya no se puede cancelar.'
      );
    }
    if (!estadosCancelables.includes(parte.status)) {
      throw new CancelPartError(
        by === 'buyer'
          ? 'El comercio ya empezó a preparar tu pedido: ya no se puede cancelar. Si hay un problema, repórtalo.'
          : 'En el estado en que está, este pedido ya no se puede cancelar.'
      );
    }

    // Si ya no sale nada, el domiciliario pedido viene por un paquete que no
    // existe: se cancela antes de tocar el estado. En un pedido de varios
    // comercios la reserva es del pedido entero y solo se cancela con la última.
    const sinDomiciliario =
      (order.fulfillment !== 'consolidated' || lastActivePart) &&
      (await cancelCourierOf(service, { id: parte.id, order_id: order.id, fulfillment: order.fulfillment }));

    // El `in` repite la condición en la base: dos cancelaciones a la vez solo
    // cambian el estado una.
    const { error: cancelError } = await service
      .from('store_orders')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancelled_by: params.actorId,
        cancel_actor: by,
        cancel_reason: reason || null,
      })
      .eq('id', parte.id)
      .in('status', estadosCancelables);
    if (cancelError) throw new Error(`No se pudo cancelar la parte: ${cancelError.message}`);

    await service.from('store_order_status_history').insert({
      store_order_id: parte.id,
      status: 'cancelled',
      notes:
        cancelHistoryNote(by, reason) +
        (params.via === 'whatsapp' ? ` (${POR_WHATSAPP})` : '') +
        (sinDomiciliario ? ' Se canceló el domiciliario en Pibox.' : ''),
      changed_by: params.actorId,
      aviso_del_pedido: !!params.groupedAviso,
    });
  }

  // Si la parte ya estaba cancelada se sigue igual: puede ser el reintento de
  // una cancelación cuya devolución falló. La base no abona dos veces.
  // Cada línea con lo que le queda: lo devuelto antes (una línea cancelada, un
  // caso) ya está en el saldo del comprador.
  const lines: RefundLine[] = (order.order_items ?? [])
    .filter((i: any) => i.store_products?.store_id === parte.store_id)
    .map((i: any) => ({
      orderItemId: i.id,
      quantity: remainingQuantity({
        quantity: Number(i.quantity),
        refunded: (i.order_refund_items ?? []).reduce((s: number, r: any) => s + Number(r.quantity), 0),
      }),
      unitPrice: Number(i.unit_price),
    }))
    .filter((l: RefundLine) => l.quantity > 0);

  const { data: previas } = await service
    .from('order_refunds')
    .select('total_amount, store_order_id, origin')
    .eq('order_id', order.id);

  const propia = (previas ?? []).find((r: any) => r.store_order_id === parte.id && (r.origin === 'store_cancel' || r.origin === 'buyer_cancel')
  );
  const alreadyRefunded = (previas ?? [])
    .filter((r: any) => r !== propia)
    .reduce((sum: number, r: any) => sum + Number(r.total_amount), 0);

  const cuenta = computeCancellationRefund(
    {
      subtotal: Number(order.subtotal ?? 0),
      serviceCommission: Number(order.service_commission_amount ?? 0),
      messagesAmount: Number(order.messages_amount ?? 0),
      platformCommission: Number(order.platform_commission_amount ?? 0),
      deliveryFee: Number(order.delivery_fee ?? 0),
      total: Number(order.total ?? 0),
    },
    lines,
    { lastActivePart, alreadyRefunded }
  );

  if (!propia && cuenta.total > 0) {
    const { error: refundError } = await service.rpc('create_order_refund', {
      p: {
        pqrs_id: '',
        origin: cancelRefundOrigin(by),
        order_id: order.id,
        store_order_id: parte.id,
        store_id: parte.store_id,
        buyer_id: order.buyer_id,
        scope: cuenta.scope,
        products_amount: cuenta.products,
        service_commission_amount: cuenta.serviceCommission,
        platform_commission_amount: cuenta.platformCommission,
        messages_amount: cuenta.messages,
        delivery_amount: cuenta.delivery,
        total_amount: cuenta.total,
        // No la tienda: a ella esta parte no se le paga, así que no hay descuento.
        liable: 'platform',
        created_by: params.actorId,
        items: cuenta.items.map((i) => ({ order_item_id: i.orderItemId, quantity: i.quantity, amount: i.amount })),
      },
    });

    if (refundError) {
      // La parte ya quedó cancelada; lo que falta es la plata. Se dice tal cual
      // para que se reintente: la ruta acepta volver a llamarse.
      console.error('cancel-store-part: no se pudo abonar la devolución', refundError);
      throw new CancelPartError(
        'La parte quedó cancelada, pero no pudimos abonarle el saldo al comprador. Intenta de nuevo en un momento.',
        503
      );
    }
  }

  // Lo cancelado antes por líneas se le descontaba al comercio porque la parte
  // se le iba a pagar. Ya no se le paga: esos descuentos se anulan. Va también
  // en un reintento, por si la primera vez no alcanzó.
  await voidLineCharges(service, parte.id, params.actorId);

  if (lastActivePart && order.status !== 'cancelled') {
    await service.from('orders').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', order.id);
  }

  const refunded = propia ? Number(propia.total_amount) : cuenta.total;

  // Los avisos van solo la primera vez, no en un reintento.
  if (!yaCancelada) {
    const aviso = {
      by,
      storeName,
      orderCode: order.code,
      reason,
      amount: `$${refunded.toLocaleString('es-CO')}`,
      wholeOrder: lastActivePart,
    };
    const alComprador = buyerCancelNotice(aviso);
    await createNotification({
      type: 'order_part_cancelled',
      title: alComprador.title,
      message: alComprador.message,
      entityType: 'order',
      entityId: order.id,
      createdBy: params.actorId,
      recipientUserIds: [order.buyer_id],
    });

    // Si no fue el comercio, su equipo se entera de que ya no tiene que preparar.
    const alComercio = storeCancelNotice({ ...aviso, orderCode: parte.code ?? order.code });
    if (alComercio) {
      const equipo = await storeTeamIds(service, parte.store_id);
      if (equipo.length > 0) {
        await createNotification({
          type: 'order_part_cancelled',
          title: alComercio.title,
          message: alComercio.message,
          entityType: 'order',
          entityId: order.id,
          createdBy: params.actorId,
          recipientUserIds: equipo,
        });
      }
    }

    if (order.fulfillment === 'consolidated') await notifyMarketplaceStaffOfOrder(
      order.id,
      lastActivePart ? 'Pedido cancelado' : 'Un comercio canceló su parte',
      lastActivePart
        ? `El pedido ${order.code} se canceló completo: ya no hay nada que recoger.`
        : `${storeName} canceló su parte del pedido ${order.code}. Ya no hay que esperarla.`
    );
  }

  // Si era la última parte que faltaba, el resto ya puede salir.
  if (!lastActivePart && order.fulfillment === 'consolidated') {
    await requestCourierIfReady(service, order.id, null, params.actorId);
  }

  return { refunded, orderCancelled: lastActivePart };
}

/**
 * Cancela en Pibox el domiciliario vigente de la parte (o del pedido, si es de
 * varios comercios) mientras no tenga el paquete. Si ya lo tiene, o Pibox no
 * deja, el pedido no se cancela. Responde si canceló alguno.
 */
async function cancelCourierOf(
  service: SupabaseClient<any>,
  part: { id: string; order_id: string; fulfillment: string | null }
): Promise<boolean> {
  const vigente = await activeBookingOfPart(service, part);
  const decision = decideCourierOnCancel(vigente?.booking ?? null);
  if (decision.action === 'block') throw new CancelPartError(decision.message);
  if (decision.action !== 'cancel' || !vigente) return false;

  try {
    const booking = await cancelBooking(decision.bookingId);
    await persistBookingSnapshot(vigente.owner, booking);
  } catch (e) {
    console.error('cancel-store-part: no se pudo cancelar el domiciliario', e);
    throw new CancelPartError(
      'No se pudo cancelar el domiciliario en Pibox, así que el pedido no se canceló. Intenta de nuevo en un momento.',
      502
    );
  }
  return true;
}

/** Anula los descuentos vigentes de las líneas canceladas de una parte que ya no se va a pagar. */
async function voidLineCharges(service: SupabaseClient<any>, storeOrderId: string, actorId: string): Promise<void> {
  const { data: refunds } = await service
    .from('order_refunds')
    .select('id, store_charges ( voided_at )')
    .eq('store_order_id', storeOrderId)
    .eq('origin', 'item_cancel')
    .eq('liable', 'store');

  for (const r of refunds ?? []) {
    // Una devolución tiene a lo más un descuento: PostgREST lo trae como objeto.
    const cargos = [(r as any).store_charges].flat().filter(Boolean);
    const vigente = cargos.some((c: any) => !c.voided_at);
    if (!vigente) continue;
    const { error } = await service.rpc('void_store_charge', {
      p_refund: (r as any).id,
      p_by: actorId,
      p_notes: 'Se canceló la parte completa: ya no se le paga al comercio.',
    });
    // Un descuento ya liquidado no se deshace acá: queda para revisarlo en Dispersiones.
    if (error) console.error('cancel-store-part: no se pudo anular el descuento de una línea', error);
  }
}
