import type { SupabaseClient } from '@supabase/supabase-js';
import { cancelOrder } from './cancel-order';
import { CancelPartError } from './cancel-store-part';
import { canEditUnpaid, type CancelableOrder } from './cancel-part-rules';

/**
 * «Modificar pedido»: el comprador devuelve a la canasta un pedido sin pagar.
 *
 * Aquí solo se cancela, con las reglas de `canEditUnpaid`. Los productos los
 * pone en la canasta el navegador, con la misma lectura de «Recomprar»
 * (`/api/orders/[id]/reorder-preview`), que ya trae el precio y las existencias
 * de hoy. Si entre el clic y la cancelación se abre un pago,
 * `cancelar_pedido_sin_pagar` vuelve a frenar con `PAGO_EN_CURSO`.
 *
 * Que el pedido sea del comprador lo comprueba la ruta antes.
 */

export const EDIT_REASON = 'Lo devolvió a la canasta para modificarlo.';

/** Si el pedido tiene un pago abierto en la pasarela. */
export async function hasPaymentInProcess(service: SupabaseClient<any>, orderId: string): Promise<boolean> {
  const { count } = await service
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('order_id', orderId)
    .eq('status', 'processing');
  return (count ?? 0) > 0;
}

export async function editUnpaidOrder(
  service: SupabaseClient<any>,
  params: { orderId: string; buyerId: string }
): Promise<void> {
  const [{ data: order }, enCurso] = await Promise.all([
    service
      .from('orders')
      .select('id, payment_status, bay_ready_at, store_orders ( status, collected_at, bay_received_at )')
      .eq('id', params.orderId)
      .maybeSingle(),
    hasPaymentInProcess(service, params.orderId),
  ]);
  if (!order) throw new CancelPartError('No encontramos ese pedido.', 404);

  const estado: CancelableOrder = {
    paymentStatus: (order as any).payment_status,
    bayReady: !!(order as any).bay_ready_at,
    parts: (((order as any).store_orders ?? []) as any[]).map((p) => ({
      status: p.status,
      leftStore: !!(p.collected_at || p.bay_received_at),
    })),
  };

  if (enCurso) {
    throw new CancelPartError(
      'Hay un pago de este pedido en curso en ZonaPagos. En unos minutos se confirma o se libera; si no se aprueba, podrás modificarlo.'
    );
  }
  if (!canEditUnpaid(estado, false)) {
    throw new CancelPartError('Este pedido ya no se puede modificar.');
  }

  await cancelOrder(service, { orderId: params.orderId, actorId: params.buyerId, by: 'buyer', reason: EDIT_REASON, silent: true });
}
