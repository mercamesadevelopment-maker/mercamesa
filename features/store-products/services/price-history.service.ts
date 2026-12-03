import type { CurrentPrices, PriceChange } from '@/lib/store-products/price-history-rules';

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'No se pudo completar.');
  return body as T;
}

export async function fetchPriceHistory(storeProductId: string) {
  return json<{ changes: PriceChange[]; current: CurrentPrices }>(
    await fetch(`/api/store-products/${encodeURIComponent(storeProductId)}/price-history`)
  );
}

export async function revertPriceChangeRequest(changeId: string) {
  await json(
    await fetch(`/api/store-products/price-history/${encodeURIComponent(changeId)}/revert`, { method: 'POST' })
  );
}
