import { useCallback, useEffect, useState } from 'react';
import type { PriceChange } from '@/lib/store-products/price-history-rules';
import { fetchPriceHistory, revertPriceChangeRequest } from '../services/price-history.service';

/**
 * El historial de precios de un producto mientras el modal está abierto, y
 * revertir un cambio. Después de revertir recarga el historial y avisa
 * (`onReverted`) para que la pantalla recargue sus productos.
 */
export function usePriceHistory(storeProductId: string | null, onReverted?: () => void) {
  const [changes, setChanges] = useState<PriceChange[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reverting, setReverting] = useState(false);

  const load = useCallback(async () => {
    if (!storeProductId) return;
    setLoading(true);
    setError(null);
    try {
      setChanges((await fetchPriceHistory(storeProductId)).changes);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.');
    } finally {
      setLoading(false);
    }
  }, [storeProductId]);

  useEffect(() => {
    setChanges([]);
    load();
  }, [load]);

  /** Devuelve el error, si lo hubo, para mostrarlo; null si quedó revertido. */
  const revert = useCallback(
    async (changeId: string): Promise<string | null> => {
      setReverting(true);
      try {
        await revertPriceChangeRequest(changeId);
        await load();
        onReverted?.();
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'No se pudo revertir.';
      } finally {
        setReverting(false);
      }
    },
    [load, onReverted]
  );

  return { changes, loading, error, reverting, revert };
}
