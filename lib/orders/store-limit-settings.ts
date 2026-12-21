import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_MAX_STORES_PER_ORDER } from '@/lib/offers/offer-limit';

/**
 * Cuántos comercios caben en un pedido (Parametrización → Reglas del pedido).
 *
 * Histórico append-only: la fila más reciente manda. La migración sembró una; si
 * falta, se usa el valor que estaba fijo (9). Sirve con el cliente del navegador
 * (la tabla se lee con sesión) y con el de servicio.
 */
export async function loadMaxStoresPerOrder(supabase: SupabaseClient<any>): Promise<number> {
  const { data, error } = await supabase
    .from('order_store_limit_history')
    .select('max_stores')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`No se pudo leer el máximo de comercios por pedido: ${error.message}`);
  return data?.max_stores ?? DEFAULT_MAX_STORES_PER_ORDER;
}
