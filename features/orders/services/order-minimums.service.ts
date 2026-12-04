import type { EffectiveMinimum, StoreMinimum } from '@/lib/orders/minimum-order';

export interface OrderMinimumsResponse {
  /** El de MercaMesa: el de los comercios sin uno propio. */
  global: StoreMinimum;
  /** El que se le exige a cada comercio pedido, por id. */
  stores: Record<string, EffectiveMinimum>;
}

/**
 * El pedido mínimo de MercaMesa y el de cada comercio (`GET /api/orders/minimums`).
 * Es un aviso: `POST /api/orders` lo vuelve a comprobar y es el que decide.
 */
export async function fetchOrderMinimums(storeIds: string[] = []): Promise<OrderMinimumsResponse> {
  const qs = storeIds.length ? `?stores=${encodeURIComponent(storeIds.join(','))}` : '';
  const res = await fetch(`/api/orders/minimums${qs}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || 'No se pudo leer el pedido mínimo');
  return json.data as OrderMinimumsResponse;
}
