import { productMinQty } from '@/lib/orders/product-minimum';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseImageUrl, PRESET_PRODUCT_CARD } from '@/lib/supabase/supabase-image';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import { resolveOfferPrices, type PrecioResuelto } from '@/lib/offers/resolve-offer-prices';
import { applyProductSearch, findSimilarProductIds } from '@/lib/search/server';

/** Lo que se ordena en la vitrina, y con qué columna de la vista. */
const ORDEN_VITRINA: Record<string, string> = {
  name: 'product_name',
  price: 'price_per_unit',
};

/** Cuántos ids caben en un `.in(...)` sin que la URL de PostgREST se desborde. */
const TANDA_DE_OFERTAS = 200;

/** Una fila de `vitrina_productos`, con las columnas que se piden. */
export interface StorefrontRow {
  id: string;
  store_id: string;
  price_per_unit: number | null;
  stock: number | null;
  is_featured: boolean | null;
  featured_at: string | null;
  product_name: string | null;
  product_image_url: string | null;
  category_name: string | null;
  parent_category_name: string | null;
  catalog_product_id: string | null;
  store_name: string | null;
  store_slug: string | null;
  marketplace_name: string | null;
  unit_abbreviation: string | null;
  /** La cantidad mínima por pedido, en la unidad del producto (`lib/orders/product-minimum.ts`). */
  min_order_qty?: number | null;
  /** «Mín. mayorista»: también cuenta como mínimo de compra (`productMinQty`). */
  wholesale_min_qty?: number | null;
}

/**
 * La vitrina pública, contra `vitrina_productos`.
 *
 * Es una vista y no la tabla con embebidos porque paginar exige ordenar contra
 * el servidor, y el nombre del producto vive en `catalog_products`: PostgREST no
 * ordena el nivel superior por una columna embebida. Aplanado, `product_name` es
 * una columna más.
 *
 * Con `page` devuelve una página y el total; sin ella, todo. Un error de la
 * consulta se lanza con el mensaje de PostgREST.
 */
export async function listStorefront(
  supabase: SupabaseClient<any>,
  params: URLSearchParams,
  storeId: string | null
): Promise<{
  data: ReturnType<typeof toStorefrontItem>[];
  count: number | null;
  paginated: boolean;
  /** No hubo coincidencias y se muestran los productos que más se parecen a lo buscado. */
  sugerido: boolean;
}> {
  const page = Number(params.get('page')) || 0;
  const paginated = page > 0;
  const search = (params.get('search') || '').trim();
  // Con la segunda red (`findSimilarProductIds`): en vez del término, estos ids.
  let parecidos: string[] | null = null;

  const construirConsulta = (from: number, to: number) => {
    let query = supabase
      .from('vitrina_productos')
      .select(
        // `product_search_text` se queda fuera a propósito: sirve para filtrar,
        // no para mostrar.
        `
          id, store_id, price_per_unit, stock, is_featured, featured_at,
          product_name, product_image_url, category_name, parent_category_name, catalog_product_id,
          store_name, store_slug, marketplace_name, unit_abbreviation, min_order_qty, wholesale_min_qty
        `,
        paginated ? { count: 'exact' } : undefined
      )
      .range(from, to);

    if (storeId) query = query.eq('store_id', storeId);

    /**
     * Un producto concreto, el de un enlace compartido (`?product=<id>`).
     *
     * La página de la tienda lo pide aparte y lo muestra arriba, resaltado.
     * Antes saltaba a la página donde caía el producto, contando su posición en
     * la lista completa; paginando contra el servidor esa lista ya no está en el
     * navegador, y calcular la posición exigiría rehacer en SQL el orden de tres
     * claves. Mostrarlo primero llega al mismo sitio y funciona con cualquier
     * filtro puesto.
     */
    const productId = params.get('product_id');
    if (productId) query = query.eq('id', productId);
    // Varios a la vez: los renglones de una lista de compras (`loadStorefrontByIds`).
    const productIds = params.get('product_ids');
    if (productIds) query = query.in('id', productIds.split(','));

    // Tolerante a errores de ortografía: «bino» encuentra «vino» (lib/search).
    if (parecidos) query = query.in('catalog_product_id', parecidos);
    else if (search) {
      query = applyProductSearch(query, search, { text: 'product_search_text', phonetic: 'product_search_phonetic' });
    }

    // Dos niveles: `category` es la categoría (la madre) y `subcategory`, la
    // categoría directa del producto.
    const category = params.get('category');
    if (category) query = query.eq('parent_category_name', category);
    const subcategory = params.get('subcategory');
    if (subcategory) query = query.eq('category_name', subcategory);

    const minPrice = params.get('min_price');
    if (minPrice) query = query.gte('price_per_unit', Number(minPrice));

    const maxPrice = params.get('max_price');
    if (maxPrice) query = query.lte('price_per_unit', Number(maxPrice));

    /**
     * Antes que los destacados, los que tienen una oferta vigente: la oferta
     * vence y es lo que más le conviene al comprador ver primero. Se decide en
     * la base (`has_active_offer`) porque la vitrina se pagina en el servidor.
     *
     * Después, los destacados primero y el orden elegido DENTRO de cada grupo:
     * es lo que hacía la página en el navegador (ordenaba destacados y resto por
     * separado) y hay que conservarlo, o paginar rompería el agrupamiento.
     *
     * `featured_at` va después del orden pedido, no antes: puesto antes mandaría
     * él —cada destacado tiene su propia fecha— y el orden elegido no se notaría.
     */
    query = query.order('has_active_offer', { ascending: false });
    query = query.order('is_featured', { ascending: false });

    const sort = params.get('sort');
    const columna = sort ? ORDEN_VITRINA[sort] : null;
    if (columna) query = query.order(columna, { ascending: params.get('dir') !== 'desc' });

    query = query.order('featured_at', { ascending: false });

    // Siempre al final: sin un orden total, dos filas empatadas pueden salir en
    // dos páginas o en ninguna.
    return query.order('id');
  };

  const consultar = async (): Promise<{ filas: StorefrontRow[]; count: number | null }> => {
    if (paginated) {
      const pageSize = Math.min(Math.max(Number(params.get('pageSize')) || 20, 1), 200);
      const from = (page - 1) * pageSize;
      const { data, count: total, error } = await construirConsulta(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      return { filas: (data ?? []) as StorefrontRow[], count: total ?? 0 };
    }
    // Sin paginar hay que recorrerla entera: PostgREST corta en 1.000 filas sin
    // avisar y hay 3.746 productos publicados. Eso llevaba tiempo escondiéndole
    // 2.746 productos al comprador.
    return { filas: await fetchAllRows<StorefrontRow>((from, to) => construirConsulta(from, to) as any), count: null };
  };

  let { filas, count } = await consultar();

  // Segunda red: si lo buscado no está ni escrito ni sonando igual, se muestran
  // los productos que más se parecen («aguacte» → aguacate). Solo en la primera
  // página: en las siguientes, sin resultados, ya no hay nada que sugerir.
  let sugerido = false;
  if (search && filas.length === 0 && page <= 1) {
    const ids = await findSimilarProductIds(supabase, search);
    if (ids.length > 0) {
      parecidos = ids;
      ({ filas, count } = await consultar());
      sugerido = filas.length > 0;
    }
  }

  /**
   * La oferta vigente de cada producto, con la MISMA función que usan la
   * cotización y la creación del pedido.
   *
   * La vitrina no las traía: la tarjeta mostraba el precio de lista y agregaba
   * el producto a ese precio, mientras el servidor cobraba con descuento. El
   * comprador veía el valor completo hasta recargar la página, que es cuando
   * `fetchCart` busca la oferta.
   */
  let precios: Map<string, PrecioResuelto>;
  try {
    precios = await preciosDeVitrina(supabase, filas);
  } catch (error: unknown) {
    // Sin ofertas la vitrina sigue sirviendo: se muestra el precio de lista, y
    // el descuento igual se aplica al cotizar y al cobrar.
    console.error('store-products: no se pudieron resolver las ofertas', error);
    precios = new Map();
  }

  return { data: filas.map((fila) => toStorefrontItem(fila, precios.get(fila.id))), count, paginated, sugerido };
}

/**
 * Estos productos tal como los muestra la vitrina, con la oferta vigente. Lo
 * que la vitrina oculta (sin publicar, sin precio, exclusivo de otro grupo) no
 * vuelve. Va por tandas para que la URL de PostgREST no se desborde.
 */
export async function loadStorefrontByIds(
  supabase: SupabaseClient<any>,
  ids: string[]
): Promise<Map<string, ReturnType<typeof toStorefrontItem>>> {
  const encontrados = new Map<string, ReturnType<typeof toStorefrontItem>>();
  const unicos = [...new Set(ids)];
  for (let i = 0; i < unicos.length; i += TANDA_DE_OFERTAS) {
    const tanda = unicos.slice(i, i + TANDA_DE_OFERTAS);
    const { data } = await listStorefront(supabase, new URLSearchParams({ product_ids: tanda.join(',') }), null);
    data.forEach((item) => encontrados.set(item.id, item));
  }
  return encontrados;
}

/**
 * Los precios resueltos de las filas de la vitrina. Paginada son a lo sumo 200;
 * sin paginar pueden ser miles, y por eso se resuelven por tandas.
 */
async function preciosDeVitrina(
  supabase: SupabaseClient<any>,
  filas: { id: string; price_per_unit: number | null }[]
): Promise<Map<string, PrecioResuelto>> {
  const precios = new Map<string, PrecioResuelto>();

  for (let i = 0; i < filas.length; i += TANDA_DE_OFERTAS) {
    const tanda = await resolveOfferPrices(supabase, filas.slice(i, i + TANDA_DE_OFERTAS) as any, false);
    tanda.forEach((precio, id) => precios.set(id, precio));
  }

  return precios;
}

/**
 * Una fila de la vista con la forma anidada que ya consumen las páginas, para
 * que aplanar la consulta no obligue a tocar `ProductCard` ni los dos listados.
 */
export function toStorefrontItem(p: StorefrontRow, precio: PrecioResuelto | undefined) {
  return {
    id: p.id,
    store_id: p.store_id,
    // Sigue siendo el precio de lista: el filtro y el orden van contra él.
    price_per_unit: p.price_per_unit,
    offer: precio?.offerId
      ? { id: precio.offerId, finalPrice: precio.finalPrice, label: precio.label, maxQtyPerOrder: precio.maxQtyPerOrder }
      : null,
    stock: p.stock,
    // El mínimo de compra: el mayor entre el mínimo por pedido y «Mín. mayorista».
    min_order_qty: productMinQty(p.min_order_qty, p.wholesale_min_qty),
    catalog_product_id: p.catalog_product_id,
    is_featured: p.is_featured,
    featured_at: p.featured_at,
    imageSignedUrl: p.product_image_url
      ? getSupabaseImageUrl('products', p.product_image_url, PRESET_PRODUCT_CARD)
      : null,
    catalog_products: {
      name: p.product_name,
      image_url: p.product_image_url,
      categories: p.category_name ? { name: p.category_name } : null,
      parent_category_name: p.parent_category_name,
    },
    stores: {
      name: p.store_name,
      slug: p.store_slug,
      marketplaces: p.marketplace_name ? { name: p.marketplace_name } : null,
    },
    measurement_units: p.unit_abbreviation ? { abbreviation: p.unit_abbreviation } : null,
  };
}
