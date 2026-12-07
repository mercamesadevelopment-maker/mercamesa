import { displayPrice } from '@/lib/offers/display-price';
import { minQtyOf } from '@/lib/orders/product-minimum';
import type { Product } from '@/features/products/types/product.types';
import type { StoreProduct } from '@/app/products/hooks/usePublicProducts';

/** Lo que hace falta de un producto de la vitrina: la tarjeta, la página y las listas lo tienen. */
export type CartableProduct = Pick<
  StoreProduct,
  'id' | 'store_id' | 'stock' | 'price_per_unit' | 'offer' | 'catalog_products' | 'stores' | 'measurement_units' | 'imageSignedUrl'
> & { min_order_qty?: number | null };

/**
 * El producto de la vitrina como lo guarda la canasta, con el precio que paga
 * este comprador. Lo comparten la tarjeta, la página del producto y las listas
 * de compras, para que no puedan agregar a precios distintos.
 */
export function toCartProduct(product: CartableProduct, role: string | null | undefined): Product {
  const precio = displayPrice(product, role);
  return {
    id: product.id,
    name: product.catalog_products?.name || 'Producto',
    cat: product.catalog_products?.categories?.name || 'Sin Categoría',
    retailPrice: precio.price,
    wsPrice: precio.listPrice,
    // Con descuento, el carrito tacha el de lista y suma el ahorro.
    listPrice: precio.hasDiscount ? precio.listPrice : undefined,
    offerId: precio.offerId,
    offerMaxQty: precio.offerMax,
    stock: product.stock ?? 0,
    minQty: minQtyOf(product.min_order_qty),
    unit: product.measurement_units?.abbreviation || 'und',
    emoji: '📦',
    image: product.imageSignedUrl || null,
    plazaId: 1,
    storeId: product.store_id,
    storeName: product.stores?.name || 'Comercio',
  } as any as Product;
}
