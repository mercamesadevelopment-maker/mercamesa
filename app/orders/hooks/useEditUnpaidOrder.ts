'use client';

import { useState } from 'react';
import { useSession } from '@/features/auth/session-context';
import { useCart } from '@/features/cart/hooks/use-cart';
import { useCartPanel } from '@/features/cart/cart-panel-context';
import { addToCartDb, clearCartDb } from '@/features/cart/services/cart.service';

/** Una línea de `/api/orders/[id]/reorder-preview`, con lo que hace falta para la canasta. */
interface PreviewLine {
  storeProductId: string | null;
  availableQty: number;
  status: 'available' | 'partial' | 'out_of_stock' | 'unavailable';
  offerId: string | null;
}

/**
 * «Modificar pedido»: un pedido sin pagar vuelve a la canasta.
 *
 * 1. Lee los productos con la lectura de «Recomprar», antes de cancelar: si
 *    falla, no se toca nada.
 * 2. Cancela el pedido (`POST /api/orders/[id]/edit`). Si hay un pago en curso,
 *    el servidor lo frena y la canasta queda como estaba.
 * 3. Reemplaza la canasta con esos productos y la abre.
 *
 * La canasta se escribe directo en la base y después se recarga (`syncCart`),
 * no con `addToCart`: ese compara contra la canasta de antes de vaciarla, y las
 * tiendas del pedido ya cabían juntas.
 */
export function useEditUnpaidOrder(onDone?: () => void) {
  const session = useSession();
  const { syncCart } = useCart();
  const panel = useCartPanel();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Productos del pedido que hoy no se pueden agregar (agotados o retirados). */
  const [skipped, setSkipped] = useState(0);

  const edit = async (orderId: string): Promise<boolean> => {
    const buyerId = session.profile?.id;
    if (!buyerId) return false;
    setEditing(true);
    setError(null);
    try {
      const preview = await fetch(`/api/orders/${orderId}/reorder-preview`);
      const previewJson = await preview.json().catch(() => ({}));
      if (!preview.ok) throw new Error(previewJson.error || 'No pudimos leer el pedido.');
      const lines = (previewJson.data?.lines ?? []) as PreviewLine[];
      const addable = lines.filter(
        (l) => l.storeProductId && l.availableQty > 0 && (l.status === 'available' || l.status === 'partial')
      );

      const res = await fetch(`/api/orders/${orderId}/edit`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'No pudimos modificar el pedido.');

      await clearCartDb(buyerId);
      for (const line of addable) {
        await addToCartDb(buyerId, line.storeProductId!, line.availableQty, line.offerId);
      }
      await syncCart();
      setSkipped(lines.length - addable.length);
      onDone?.();
      panel.open();
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No pudimos modificar el pedido.');
      return false;
    } finally {
      setEditing(false);
    }
  };

  return { edit, editing, error, skipped, clearError: () => setError(null) };
}
