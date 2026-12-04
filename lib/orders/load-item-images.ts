import type { SupabaseClient } from '@supabase/supabase-js';
import { orderItemImageUrl } from './item-image';

/**
 * La foto del catálogo de cada producto de tienda, en una sola consulta.
 * Devuelve `store_product_id → URL`; los que no tienen foto no entran.
 *
 * Se llama con ids que ya salieron de pedidos del usuario de la sesión.
 */
export async function loadOrderItemImages(
  supabase: SupabaseClient<any>,
  products: { store_product_id?: string | null }[]
): Promise<Map<string, string>> {
  const ids = [...new Set(products.map((p) => p.store_product_id).filter((id): id is string => !!id))];
  const out = new Map<string, string>();
  if (ids.length === 0) return out;

  const { data, error } = await supabase
    .from('store_products')
    .select('id, catalog_products ( image_url )')
    .in('id', ids);
  // Sin fotos el pedido se sigue viendo: no vale la pena tumbar la página.
  if (error) return out;

  for (const row of (data ?? []) as any[]) {
    const url = orderItemImageUrl(row.catalog_products?.image_url);
    if (url) out.set(row.id, url);
  }
  return out;
}
