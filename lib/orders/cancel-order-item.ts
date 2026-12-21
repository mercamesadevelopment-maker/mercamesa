import type { SupabaseClient } from '@supabase/supabase-js';
import { computeRefund } from '@/lib/pqrs/refund-amount';
import { createNotification } from '@/lib/notifications/create-notification';
import { notifyMarketplaceStaffOfOrder } from '@/lib/marketplace-staff/notify';
import { formatCOP } from '@/lib/utils/format';
import { cancelStorePart, CancelPartError } from './cancel-store-part';
import {
  MIN_CANCEL_REASON,
  cancelQuantityError,
  cancelsWholePart,
  isCancelablePartStatus,
  remainingQuantity,
  type LineQuantities,
} from './cancel-part-rules';

/**
 * El comercio no tiene un producto del pedido, o no todo lo pedido: esa línea
 * (o parte de su cantidad) se cancela y el resto sale.
 *
 * Al comprador se le abona como saldo a favor lo que pagó por eso, con su parte
 * de las comisiones; el domicilio y los mensajes no, porque el pedido sí sale.
 * La devolución encola su nota crédito como cualquier otra.
 *
 * Al comercio sí se le descuenta (`liable = 'store'`): la parte se le paga por
 * su subtotal, que incluye lo que no entregó.
 *
 * Si con esto ya no queda nada de la parte por despachar, no es una línea más:
 * se cancela la parte entera (`cancelStorePart`), que en un pedido de un solo
 * comercio cancela el pedido y devuelve también el domicilio.
 */

export interface CancelItemResult {
  /** Lo abonado al comprador como saldo a favor. */
  refunded: number;
  /** Era lo último de la parte: se canceló la parte entera. */
  partCancelled: boolean;
  /** No quedó ninguna parte en pie: el pedido entero se canceló. */
  orderCancelled: boolean;
}

export async function cancelOrderItem(
  service: SupabaseClient<any>,
  params: { storeOrderId: string; orderItemId: string; quantity: number; reason: string; actorId: string }
): Promise<CancelItemResult> {
  const reason = params.reason.trim();
  if (reason.length < MIN_CANCEL_REASON) {
    throw new CancelPartError(
      `Cuéntale al comprador por qué no lo tienes (mínimo ${MIN_CANCEL_REASON} caracteres).`,
      400
    );
  }

  const { data: parte } = await service
    .from('store_orders')
    .select(
      `id, code, status, store_id, collected_at, bay_received_at, stores ( name ),
       orders (
         id, code, buyer_id, payment_status, fulfillment, bay_ready_at,
         subtotal, total, delivery_fee, service_commission_amount, messages_amount, platform_commission_amount,
         order_items ( id, catalog_name, unit_name, quantity, unit_price, store_products ( store_id ), order_refund_items ( quantity ) )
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
  if (order.bay_ready_at || (parte as any).collected_at || (parte as any).bay_received_at) {
    throw new CancelPartError('Este pedido ya salió del comercio: se le entregó al patinador o a la bahía.');
  }
  if (!isCancelablePartStatus(parte.status)) {
    throw new CancelPartError('En el estado en que está, este pedido ya no se puede cambiar.');
  }

  const propias = (order.order_items ?? []).filter((i: any) => i.store_products?.store_id === parte.store_id);
  const lineas: LineQuantities[] = propias.map((i: any) => ({
    id: i.id,
    quantity: Number(i.quantity),
    refunded: (i.order_refund_items ?? []).reduce((s: number, r: any) => s + Number(r.quantity), 0),
  }));

  const item = propias.find((i: any) => i.id === params.orderItemId);
  const linea = lineas.find((l) => l.id === params.orderItemId);
  if (!item || !linea) throw new CancelPartError('Ese producto no es de tu parte del pedido.', 404);

  const quantity = Number(params.quantity);
  const errorCantidad = cancelQuantityError(quantity, remainingQuantity(linea));
  if (errorCantidad) throw new CancelPartError(errorCantidad, 400);

  // Lo último que quedaba: se cancela la parte entera, con su propia cuenta.
  if (cancelsWholePart(lineas, linea.id, quantity)) {
    const r = await cancelStorePart(service, { storeOrderId: parte.id, actorId: params.actorId, reason });
    return { refunded: r.refunded, partCancelled: true, orderCancelled: r.orderCancelled };
  }

  const cuenta = computeRefund(
    {
      subtotal: Number(order.subtotal ?? 0),
      serviceCommission: Number(order.service_commission_amount ?? 0),
      messagesAmount: Number(order.messages_amount ?? 0),
      platformCommission: Number(order.platform_commission_amount ?? 0),
      deliveryFee: Number(order.delivery_fee ?? 0),
      total: Number(order.total ?? 0),
    },
    [{ orderItemId: item.id, quantity, unitPrice: Number(item.unit_price) }],
    'items'
  );

  const { error: refundError } = await service.rpc('create_order_refund', {
    p: {
      pqrs_id: '',
      origin: 'item_cancel',
      order_id: order.id,
      store_order_id: parte.id,
      store_id: parte.store_id,
      buyer_id: order.buyer_id,
      scope: 'items',
      products_amount: cuenta.products,
      service_commission_amount: cuenta.serviceCommission,
      platform_commission_amount: cuenta.platformCommission,
      messages_amount: 0,
      delivery_amount: 0,
      total_amount: cuenta.total,
      // La parte se le paga por su subtotal: lo que no entregó se le descuenta.
      liable: 'store',
      created_by: params.actorId,
      items: cuenta.items.map((i) => ({ order_item_id: i.orderItemId, quantity: i.quantity, amount: i.amount })),
    },
  });

  if (refundError) {
    if (refundError.message?.includes('CANTIDAD_EXCEDE_PEDIDO')) {
      throw new CancelPartError('Ese producto ya se canceló: recarga el pedido para ver cómo quedó.');
    }
    console.error('cancel-order-item: no se pudo abonar la devolución', refundError);
    throw new Error(`No se pudo cancelar el producto: ${refundError.message}`);
  }

  const producto = `${item.catalog_name} × ${quantity} ${item.unit_name ?? ''}`.trim();
  const monto = formatCOP(cuenta.total);

  await service.from('store_order_status_history').insert({
    store_order_id: parte.id,
    status: parte.status,
    notes: `Se canceló ${producto}: ${reason} Se le abonaron ${monto} al comprador como saldo a favor.`,
    changed_by: params.actorId,
  });

  await createNotification({
    type: 'order_part_cancelled',
    title: 'Un producto de tu pedido no estaba disponible',
    message: `${storeName} no tenía ${producto} de tu pedido ${order.code}: ${reason} Te abonamos ${monto} como saldo a favor; el resto de tu pedido sigue.`,
    entityType: 'order',
    entityId: order.id,
    createdBy: params.actorId,
    recipientUserIds: [order.buyer_id],
  });

  if (order.fulfillment === 'consolidated') {
    await notifyMarketplaceStaffOfOrder(
      order.id,
      'Un comercio canceló un producto',
      `${storeName} canceló ${producto} del pedido ${order.code}. El resto de su parte sigue.`
    );
  }

  return { refunded: cuenta.total, partCancelled: false, orderCancelled: false };
}
