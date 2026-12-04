import { getSupabaseImageUrl } from '@/lib/supabase/supabase-image';
import { formatQuantity } from '@/lib/utils/format';

/**
 * La foto y la unidad de un producto dentro de un pedido, iguales para quien lo
 * compró (Mis pedidos) y para quien lo despacha (admin y comerciante).
 *
 * La foto es la del catálogo maestro, en su derivado `thumb` (200×200): el
 * renglón del pedido la muestra pequeña.
 */
export function orderItemImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return getSupabaseImageUrl('products', path, 'thumb') || null;
}

/** «2 kg», «1,5 lb», «3 und». Sin unidad guardada, «und». */
export function orderItemQtyLabel(qty: number | string, unit: string | null | undefined): string {
  return `${formatQuantity(Number(qty) || 0)} ${unit?.trim() || 'und'}`;
}

/** La unidad sola, para «$3.000 / kg». */
export function orderItemUnit(unit: string | null | undefined): string {
  return unit?.trim() || 'und';
}

/**
 * Le pone `image_url` a cada producto del JSON `products` de `orders_detail_view`,
 * que no la trae. Los que no tienen foto quedan como estaban.
 */
export function withItemImages<T extends { store_product_id?: string | null }>(
  products: T[] | null | undefined,
  imageByStoreProductId: Map<string, string>
): (T & { image_url?: string })[] {
  return (products ?? []).map((p) => {
    const url = p.store_product_id ? imageByStoreProductId.get(p.store_product_id) : undefined;
    return url ? { ...p, image_url: url } : p;
  });
}
