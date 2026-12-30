import type { SupabaseClient } from '@supabase/supabase-js';
import { CancelPartError, cancelStorePart } from './cancel-store-part';
import { canCancelPaidPart, canCancelUnpaid, canCancelWholeOrder, POR_WHATSAPP, type CancelActor, type CancelableOrder } from './cancel-part-rules';
import { recordWholeOrderCancelAviso } from '@/lib/whatsapp-events/order-cancel-aviso';

/**
 * Cancela un pedido, o una parte, desde el comprador o desde MercaMesa.
 *
 * - Sin pagar: el pedido entero, con `cancelar_pedido_sin_pagar`. No hay plata
 *   que devolver; el saldo apartado se libera solo.
 * - Pagado, con `storeOrderId`: esa parte, con `cancelStorePart`.
 * - Pagado, sin `storeOrderId`: cada parte en pie, una por una. La última
 *   devuelve también el domicilio.
 *
 * Quién puede tocar el pedido (el dueño, un admin) lo comprueba la ruta antes.
 * El comercio sigue cancelando su parte por `/api/store-orders/[id]/cancel`.
 */

export interface CancelOrderResult {
  /** Lo abonado al comprador como saldo a favor (0 si no estaba pagado). */
  refunded: number;
  /** El pedido entero quedó cancelado. */
  orderCancelled: boolean;
}

/** Errores de `cancelar_pedido_sin_pagar`, dichos para la persona. */
const MENSAJES_SQL: Record<string, string> = {
  PEDIDO_NO_EXISTE: 'No encontramos ese pedido.',
  PEDIDO_PAGADO: 'Este pedido ya se pagó: vuelve a cargar la página.',
  PEDIDO_YA_CANCELADO: 'Este pedido ya está cancelado.',
  PEDIDO_EN_PROCESO: 'Este pedido ya empezó a prepararse: ya no se puede cancelar.',
  PAGO_EN_CURSO:
    'Hay un pago de este pedido en curso en ZonaPagos. En unos minutos se confirma o se libera; si no se aprueba, podrás cancelarlo.',
};

export async function cancelOrder(
  service: SupabaseClient<any>,
  params: {
    orderId: string;
    storeOrderId?: string | null;
    actorId: string;
    by: Exclude<CancelActor, 'store'>;
    reason: string;
    /** Por dónde llegó: solo para la nota del historial. */
    via?: 'whatsapp';
    /** Sin aviso a Meteor: «Modificar pedido» devuelve a la canasta, no cancela. Solo sin pagar. */
    silent?: boolean;
  }
): Promise<CancelOrderResult> {
  const { data: order } = await service
    .from('orders')
    .select(
      'id, payment_status, bay_ready_at, store_orders ( id, status, collected_at, bay_received_at )'
    )
    .eq('id', params.orderId)
    .maybeSingle();

  if (!order) throw new CancelPartError('No encontramos ese pedido.', 404);

  const partes = ((order as any).store_orders ?? []) as {
    id: string;
    status: string;
    collected_at: string | null;
    bay_received_at: string | null;
  }[];
  const estado: CancelableOrder = {
    paymentStatus: (order as any).payment_status,
    bayReady: !!(order as any).bay_ready_at,
    parts: partes.map((p) => ({ status: p.status, leftStore: !!(p.collected_at || p.bay_received_at) })),
  };

  if (params.storeOrderId && !partes.some((p) => p.id === params.storeOrderId)) {
    throw new CancelPartError('Esa parte no es de este pedido.', 404);
  }

  // Sin pagar: siempre el pedido entero, aunque se pida desde una parte. Una
  // parte suelta de un pedido sin pagar no tiene sentido: se paga todo junto.
  if (estado.paymentStatus !== 'approved' && estado.paymentStatus !== 'paid') {
    if (!canCancelUnpaid(estado)) {
      throw new CancelPartError('Este pedido ya no se puede cancelar.');
    }
    const { error } = await service.rpc('cancelar_pedido_sin_pagar', {
      p_order_id: params.orderId,
      p_actor: params.actorId,
      p_reason: params.reason.trim(),
      p_actor_kind: params.by,
      p_canal: params.via === 'whatsapp' ? POR_WHATSAPP : null,
      p_avisar: !params.silent,
    });
    if (error) {
      const codigo = Object.keys(MENSAJES_SQL).find((c) => error.message.includes(c));
      if (codigo) throw new CancelPartError(MENSAJES_SQL[codigo], codigo === 'PEDIDO_NO_EXISTE' ? 404 : 409);
      throw new Error(`No se pudo cancelar el pedido: ${error.message}`);
    }
    return { refunded: 0, orderCancelled: true };
  }

  if (params.storeOrderId) {
    const parte = partes.find((p) => p.id === params.storeOrderId)!;
    if (!canCancelPaidPart(estado, { status: parte.status, leftStore: !!(parte.collected_at || parte.bay_received_at) }, params.by)) {
      throw new CancelPartError(
        params.by === 'buyer'
          ? 'El comercio ya empezó a preparar esta parte: ya no se puede cancelar. Si hay un problema, repórtalo.'
          : 'En el estado en que está, esta parte ya no se puede cancelar.'
      );
    }
    return cancelStorePart(service, { ...params, storeOrderId: params.storeOrderId });
  }

  if (!canCancelWholeOrder(estado, params.by)) {
    throw new CancelPartError(
      params.by === 'buyer'
        ? 'Algún comercio ya empezó a preparar tu pedido: ya no se puede cancelar completo. Puedes cancelar lo de los demás.'
        : 'Alguna parte ya no se puede cancelar: cancélalas una por una.'
    );
  }

  // Una cancelación, un aviso: las partes no avisan solas (`groupedAviso`) y al
  // final sale uno del pedido. Si el recorrido falla a la mitad, igual se
  // registra lo que alcanzó a cancelarse.
  const inicio = new Date().toISOString();
  let refunded = 0;
  let orderCancelled = false;
  try {
    for (const parte of partes.filter((p) => p.status !== 'cancelled' && p.status !== 'returned')) {
      const r = await cancelStorePart(service, { ...params, storeOrderId: parte.id, groupedAviso: true });
      refunded += r.refunded;
      orderCancelled = r.orderCancelled;
    }
  } finally {
    // Se mira en la base: una parte puede quedar cancelada aunque su llamada
    // falle después (la devolución no se abonó).
    const { count } = await service
      .from('store_orders')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', params.orderId)
      .gte('cancelled_at', inicio);
    if ((count ?? 0) > 0) {
      await service
        .from('orders')
        .update({
          cancelled_at: inicio,
          cancelled_by: params.actorId,
          cancel_actor: params.by,
          cancel_reason: params.reason.trim() || null,
        })
        .eq('id', params.orderId);
      await recordWholeOrderCancelAviso(service, params.orderId);
    }
  }
  return { refunded, orderCancelled };
}
