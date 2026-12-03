'use client';

import { ShoppingBasket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCartPanel } from '@/features/cart/cart-panel-context';
import { useAddListToCart } from '../hooks/use-add-list-to-cart';
import type { ShoppingListItemView } from '../types/shopping-list.types';

/** «Agregar todo a la canasta», con el resumen de lo que entró y lo que no. */
export function AddListToCartButton({ items, label = 'Agregar todo a la canasta' }: { items: ShoppingListItemView[]; label?: string }) {
  const { addAll, adding, summary } = useAddListToCart();
  const cartPanel = useCartPanel();

  const handle = async () => {
    const plan = await addAll(items);
    if (plan.add.length > 0) cartPanel.open();
  };

  return (
    <div className="space-y-2">
      <Button onClick={handle} loading={adding} disabled={items.length === 0}>
        <ShoppingBasket className="h-4 w-4" />
        {label}
      </Button>
      {summary && (
        <p role="status" className="rounded-2xl bg-mm-gbg px-4 py-3 text-sm text-mm-g">
          {summary}
        </p>
      )}
    </div>
  );
}
