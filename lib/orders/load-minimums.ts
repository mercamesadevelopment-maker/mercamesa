import type { SupabaseClient } from '@supabase/supabase-js';
import { loadOrderMinimums } from '@/lib/pricing/settings';
import { effectiveMinimum, type EffectiveMinimum } from './minimum-order';

/**
 * El pedido mínimo que se le exige a cada comercio: el suyo o, campo por campo,
 * el de MercaMesa. Una consulta a `stores` y una a la tarifa vigente.
 *
 * Los comercios que no existen no entran al mapa (no exigen nada).
 */
export async function loadStoreMinimums(
  supabase: SupabaseClient<any>,
  storeIds: string[]
): Promise<Map<string, EffectiveMinimum>> {
  const ids = [...new Set(storeIds.filter(Boolean))];
  const out = new Map<string, EffectiveMinimum>();
  if (ids.length === 0) return out;

  const [global, { data, error }] = await Promise.all([
    loadOrderMinimums(supabase),
    supabase.from('stores').select('id, min_order_price, min_order_weight_kg').in('id', ids),
  ]);
  if (error) throw new Error(`No se pudo leer el pedido mínimo de los comercios: ${error.message}`);

  for (const store of (data ?? []) as { id: string; min_order_price: number | null; min_order_weight_kg: number | null }[]) {
    out.set(String(store.id), effectiveMinimum(store, global));
  }
  return out;
}
