'use client';

import { useCart } from '@/features/cart/hooks/use-cart';
import { useSession } from '@/features/auth/session-context';
import { displayPrice } from '@/lib/offers/display-price';
import { discountPct } from '@/features/cart/utils/cart-savings';
import { maxQtyFor } from '@/lib/offers/offer-limit';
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

  /** `true` si quedó en la canasta. */
  const add = () =>
    // La oferta queda guardada en `cart_items`, igual que al agregar desde una oferta.
    addToCart(toCartProduct(product, session.role), 1, precio.offerId);

  return {
    ...precio,
    pct: discountPct(precio.listPrice, precio.price),
    stock,
    qty,
    /** Las existencias o, si es menor, el máximo por pedido de la oferta. */
    tope: maxQtyFor(stock, precio.offerMax),
    unit: product.measurement_units?.abbreviation || 'und',
    add,
    setQty: (next: number) => updateCartQty(product.id, next),
  };
}
