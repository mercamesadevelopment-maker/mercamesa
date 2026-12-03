'use client';

import { useCallback, useEffect, useState } from 'react';
import { shoppingListsService } from '../services/shopping-lists.service';
import type { SharedListView } from '../types/shopping-list.types';

/** Una lista que alguien compartió, y guardarse una copia. */
export function useSharedList(token: string) {
  const [list, setList] = useState<SharedListView | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [copy, setCopy] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    let vigente = true;
    setLoading(true);
    shoppingListsService
      .getShared(token)
      .then((l) => vigente && setList(l))
      .catch((e: Error) => {
        if (!vigente) return;
        // El servidor responde 404 tanto si no existe como si dejaron de compartirla.
        if (/no encontramos/i.test(e.message)) setNotFound(true);
        else setError(e.message);
      })
      .finally(() => vigente && setLoading(false));
    return () => {
      vigente = false;
    };
  }, [token]);

  const saveCopy = useCallback(async () => {
    setCopying(true);
    setError(null);
    try {
      setCopy(await shoppingListsService.copyShared(token));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCopying(false);
    }
  }, [token]);

  return { list, loading, notFound, error, copying, copy, saveCopy };
}
