import type { OrderPayoutStatus } from '@/lib/payouts/order-payout-status';

/** Si a la tienda ya se le pagó la parte. Quien no puede verlo recibe 404: no hay nada que mostrar. */
export async function fetchOrderPayoutStatusService(storeOrderId: string): Promise<OrderPayoutStatus | null> {
  const response = await fetch(`/api/store-orders/${encodeURIComponent(storeOrderId)}/payout`);
  if (response.status === 404) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error || 'No se pudo consultar el pago al comercio.');
  return (result.data as OrderPayoutStatus | null) ?? null;
}
