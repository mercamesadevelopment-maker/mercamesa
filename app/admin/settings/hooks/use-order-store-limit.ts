'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  addOrderStoreLimitService,
  getOrderStoreLimitService,
  type OrderStoreLimitRow,
} from '../services/settings.service';

/** El máximo de comercios por pedido y su histórico. La primera fila es la vigente. */
export function useOrderStoreLimit() {
  const [history, setHistory] = useState<OrderStoreLimitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setHistory(await getOrderStoreLimitService());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el parámetro.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const guardar = useCallback(
    async (valores: { maxStores: number; notes: string }) => {
      await addOrderStoreLimitService(valores);
      await fetchHistory();
    },
    [fetchHistory]
  );

  return { history, vigente: history[0] ?? null, loading, error, guardar };
}
