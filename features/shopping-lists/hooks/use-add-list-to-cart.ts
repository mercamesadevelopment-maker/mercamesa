'use client';

import { minQtyOf } from '@/lib/orders/product-minimum';
import { useState } from 'react';
import { useCart } from '@/features/cart/hooks/use-cart';
import { useCartState } from '@/features/cart/cart-context';
import { useSession } from '@/features/auth/session-context';
import { fetchPickupGroup } from '@/features/cart/services/cart.service';
import { displayPrice } from '@/lib/offers/display-price';
import { cartPlanSummary, planCartFromList, type PlannableItem } from '@/lib/shopping-lists/rules';
import { toCartProduct } from '@/features/products/utils/cart-product';
import type { ShoppingListItemView } from '../types/shopping-list.types';

type Plannable = PlannableItem & { view: ShoppingListItemView };

/**
 * Pasa los renglones de una lista a la canasta, con las mismas reglas que
 * agregar uno por uno (`planCartFromList`), y deja el resumen de lo que entró y
 * lo que no.
 */
export function useAddListToCart() {
  const { cart, addToCart } = useCart();
  const { maxStores } = useCartState();
  const session = useSession();
  const [adding, setAdding] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const addAll = async (items: ShoppingListItemView[]) => {
    setAdding(true);
    setSummary(null);
    try {
      const tiendas = [...new Set(cart.map((i) => String(i.storeId)))];
      const punto = tiendas.length > 0 ? await fetchPickupGroup(tiendas[0]) : null;

      const plannable: Plannable[] = items.map((view) => ({
        view,
        storeProductId: view.storeProductId,
        name: view.name,
        quantity: view.quantity,
        available: !!view.product,
        stock: Number(view.product?.stock ?? 0),
        storeId: view.storeId,
        pickupGroup: view.pickupGroup,
        offerMax: view.product ? displayPrice(view.product, session.role).offerMax : null,
        minQty: minQtyOf(view.product?.min_order_qty),
      }));

      const plan = planCartFromList(plannable, tiendas, punto, maxStores);
      for (const { item, qty } of plan.add) {
        const product = item.view.product!;
        await addToCart(toCartProduct(product, session.role), qty, displayPrice(product, session.role).offerId);
      }
      setSummary(cartPlanSummary(plan));
      return plan;
    } finally {
      setAdding(false);
    }
  };

  return { addAll, adding, summary, clearSummary: () => setSummary(null) };
}
