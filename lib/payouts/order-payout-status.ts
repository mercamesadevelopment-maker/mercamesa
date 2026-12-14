import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Si a la tienda ya se le pagó una parte de pedido. Lo ven el admin, el
 * superadmin y la tienda; el comprador no.
 */
export interface OrderPayoutStatus {
  state: 'paid' | 'pending';
  consecutive: number | null;
  paidAt: string | null;
}

type Fila = { paid_at: string | null; payouts: { consecutive: number | null; status: string } | null };

/**
 * Solo cuenta una dispersión aprobada: un borrador todavía se puede cancelar y una
 * cancelada ya no paga nada. Sin una aprobada, `null`: no hay nada que mostrar.
 */
export function toOrderPayoutStatus(filas: Fila[]): OrderPayoutStatus | null {
  const aprobada = filas.find((f) => f.payouts?.status === 'approved');
  if (!aprobada) return null;
  return {
    state: aprobada.paid_at ? 'paid' : 'pending',
    consecutive: aprobada.payouts?.consecutive ?? null,
    paidAt: aprobada.paid_at,
  };
}

export async function loadOrderPayoutStatus(
  service: SupabaseClient<any>,
  storeOrderId: string
): Promise<OrderPayoutStatus | null> {
  const { data, error } = await service
    .from('payout_items')
    .select('paid_at, payouts!inner ( consecutive, status )')
    .eq('store_order_id', storeOrderId);
  if (error) throw new Error(`No se pudo leer el pago al comercio: ${error.message}`);
  return toOrderPayoutStatus((data ?? []) as unknown as Fila[]);
}
