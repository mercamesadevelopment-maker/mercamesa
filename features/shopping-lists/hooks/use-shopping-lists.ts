'use client';

import { useCallback, useEffect, useState } from 'react';
import { shoppingListsService } from '../services/shopping-lists.service';
import type { ShoppingListSummary } from '../types/shopping-list.types';

/** Las listas del usuario, con crear, renombrar y borrar. */
export function useShoppingLists(enabled = true) {
  const [lists, setLists] = useState<ShoppingListSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLists(await shoppingListsService.list());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) refresh();
  }, [enabled, refresh]);

  const create = useCallback(
    async (name: string) => {
      const { id } = await shoppingListsService.create(name);
      await refresh();
      return id;
    },
    [refresh]
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      await shoppingListsService.rename(id, name);
      await refresh();
    },
    [refresh]
  );

  const remove = useCallback(
    async (id: string) => {
      await shoppingListsService.remove(id);
      setLists((prev) => prev.filter((l) => l.id !== id));
    },
    [refresh]
  );

  return { lists, loading, error, refresh, create, rename, remove };
}
