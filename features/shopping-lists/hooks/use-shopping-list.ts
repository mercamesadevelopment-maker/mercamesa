'use client';

import { useCallback, useEffect, useState } from 'react';
import { shoppingListsService } from '../services/shopping-lists.service';
import type { ShoppingListDetail } from '../types/shopping-list.types';

/** Una lista del usuario con sus renglones, y lo que se le puede cambiar. */
export function useShoppingList(listId: string | null) {
  const [list, setList] = useState<ShoppingListDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!listId) return;
    setLoading(true);
    setError(null);
    try {
      setList(await shoppingListsService.get(listId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    setList(null);
    refresh();
  }, [refresh]);

  /** Cambia en pantalla de una vez y lo guarda; si falla, vuelve a leer la lista. */
  const run = useCallback(
    async (optimistic: (l: ShoppingListDetail) => ShoppingListDetail, action: () => Promise<unknown>) => {
      setList((l) => (l ? optimistic(l) : l));
      setError(null);
      try {
        await action();
      } catch (e) {
        setError((e as Error).message);
        await refresh();
      }
    },
    [refresh]
  );

  const setItemQty = (itemId: string, quantity: number) =>
    listId &&
    run(
      (l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, quantity } : i)) }),
      () => shoppingListsService.setItemQty(listId, itemId, quantity)
    );

  const removeItem = (itemId: string) =>
    listId &&
    run(
      (l) => ({ ...l, items: l.items.filter((i) => i.id !== itemId) }),
      () => shoppingListsService.removeItem(listId, itemId)
    );

  /** Devuelve el token del link. */
  const share = async (): Promise<string | null> => {
    if (!listId) return null;
    try {
      const { token } = await shoppingListsService.share(listId);
      setList((l) => (l ? { ...l, shareToken: token } : l));
      return token;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  };

  const unshare = () =>
    listId && run((l) => ({ ...l, shareToken: null }), () => shoppingListsService.unshare(listId));

  return { list, loading, error, refresh, setItemQty, removeItem, share, unshare };
}
