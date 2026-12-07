'use client';

import { useCart } from '@/features/cart/hooks/use-cart';
import { useSession } from '@/features/auth/session-context';
import { displayPrice } from '@/lib/offers/display-price';
import { discountPct } from '@/features/cart/utils/cart-savings';
import { maxQtyFor } from '@/lib/offers/offer-limit';
import { initialQty, minQtyOf } from '@/lib/orders/product-minimum';
import { toCartProduct, type CartableProduct } from '@/features/products/utils/cart-product';

export type { CartableProduct };

/**
 * Un producto de la vitrina frente a la canasta: el precio que paga este
 * comprador, cuánto lleva y hasta cuánto puede llevar, y cómo agregarlo.
 *
 * Lo comparten la tarjeta y la página del producto, para que no puedan mostrar
 * un precio distinto ni agregar con datos distintos.
 */
export function useProductCart(product: CartableProduct) {
  const { cart, addToCart, updateCartQty } = useCart();
  const session = useSession();

  const precio = displayPrice(product, session.role);
  const stock = Number(product.stock ?? 0);
  const qty = cart.find((i) => String(i.id) === String(product.id))?.qty ?? 0;
  const tope = maxQtyFor(stock, precio.offerMax);
  /** La cantidad mínima por pedido; 1 es sin mínimo. */
  const minQty = minQtyOf(product.min_order_qty);
  /** Con cuánto entra: su mínimo, o `null` si las existencias no alcanzan. */
  const primera = initialQty(minQty, tope);

  /** `true` si quedó en la canasta. */
  const add = async () => {
    if (primera === null) return false;
    // Entra con su mínimo («se vende desde 20 kg»), no con 1.
    // La oferta queda guardada en `cart_items`, igual que al agregar desde una oferta.
    return addToCart(toCartProduct(product, session.role), primera, precio.offerId);
  };

  return {
    ...precio,
    pct: discountPct(precio.listPrice, precio.price),
    stock,
    qty,
    /** Las existencias o, si es menor, el máximo por pedido de la oferta. */
    tope,
    minQty,
    /** Si se puede agregar: las existencias alcanzan su mínimo. */
    canAdd: primera !== null,
    unit: product.measurement_units?.abbreviation || 'und',
    add,
    // Por debajo del mínimo, el producto sale de la canasta.
    setQty: (next: number) => updateCartQty(product.id, next < minQty ? 0 : next),
  };
}
