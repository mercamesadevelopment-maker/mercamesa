'use client';

import { useCallback, useState } from 'react';
import type { Payout, PayoutDetalle, Elegibles, EstadoDePruebas } from '../types/payouts';

async function handle<T>(res: Response): Promise<T> {
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? 'Request failed');
  return json as T;
}

/**
 * Las liquidaciones.
 *
 * `descargar` no usa `window.open`: la ruta del archivo comprueba el permiso y
 * devuelve el contenido, no una URL. Se trae con `fetch` y se dispara la
 * descarga desde el blob, así el archivo nunca queda en una URL que alguien
 * pueda reenviar.
 */
export function usePayouts(query = '') {
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPayouts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await handle<{ data: Payout[] }>(await fetch(`/api/admin/payouts${query}`));
      setPayouts(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando las liquidaciones');
    } finally {
      setLoading(false);
    }
  }, [query]);

  const fetchElegibles = useCallback(async (): Promise<Elegibles> => {
    const { data } = await handle<{ data: Elegibles }>(
      await fetch('/api/admin/payouts/eligible')
    );
    return data;
  }, []);

  const fetchDetalle = useCallback(async (id: string): Promise<PayoutDetalle> => {
    const { data } = await handle<{ data: PayoutDetalle }>(
      await fetch(`/api/admin/payouts/${id}`)
    );
    return data;
  }, []);

  const crearBorrador = useCallback(async () => {
    const r = await handle<{ itemsCount: number; storesCount: number; totalAmount: number }>(
      await fetch('/api/admin/payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    await fetchPayouts();
    return r;
  }, [fetchPayouts]);

  const aprobar = useCallback(
    async (id: string) => {
      const r = await handle<{ fileName: string; storesCount: number; totalAmount: number }>(
        await fetch(`/api/admin/payouts/${id}/approve`, { method: 'POST' })
      );
      await fetchPayouts();
      return r;
    },
    [fetchPayouts]
  );

  const regenerar = useCallback(
    async (id: string) => {
      const r = await handle<{ fileName: string; storesCount: number; totalAmount: number; cuentasCambiadas: string[] }>(
        await fetch(`/api/admin/payouts/${id}/regenerate`, { method: 'POST' })
      );
      await fetchPayouts();
      return r;
    },
    [fetchPayouts]
  );

  const cancelar = useCallback(
    async (id: string, notes?: string) => {
      await handle(
        await fetch(`/api/admin/payouts/${id}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes }),
        })
      );
      await fetchPayouts();
    },
    [fetchPayouts]
  );

  /** El pago de prueba de cada cuenta verificada. */
  const fetchPruebas = useCallback(async (): Promise<EstadoDePruebas> => {
    const { data } = await handle<{ data: EstadoDePruebas }>(await fetch('/api/admin/payouts/test'));
    return data;
  }, []);

  /** Arma la dispersión de prueba en borrador, con una línea por cuenta sin validar. */
  const crearPrueba = useCallback(async () => {
    const { data } = await handle<{ data: { accounts: number; amount: number; totalAmount: number } }>(
      await fetch('/api/admin/payouts/test', { method: 'POST' })
    );
    await fetchPayouts();
    return data;
  }, [fetchPayouts]);

  /** El pago de prueba no llegó: se le pide al comercio corregir la cuenta. */
  const marcarFallida = useCallback(async (itemId: string) => {
    await handle(await fetch(`/api/admin/payout-items/${itemId}/failed`, { method: 'POST' }));
  }, []);

  /** Marca órdenes de una dispersión aprobada como pagadas: unas o todas las que faltan. */
  const marcarPagadas = useCallback(async (id: string, itemIds: string[] | 'todas') => {
    await handle(
      await fetch(`/api/admin/payouts/${id}/paid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(itemIds === 'todas' ? { all: true } : { itemIds }),
      })
    );
  }, []);

  const descargar = useCallback(async (id: string, fileName: string) => {
    const res = await fetch(`/api/admin/payouts/${id}/file`);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json.error ?? 'No se pudo descargar el archivo');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  return {
    payouts,
    loading,
    error,
    fetchPayouts,
    fetchElegibles,
    fetchDetalle,
    crearBorrador,
    aprobar,
    regenerar,
    cancelar,
    marcarPagadas,
    fetchPruebas,
    crearPrueba,
    marcarFallida,
    descargar,
  };
}
