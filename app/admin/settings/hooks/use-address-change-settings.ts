'use client';

import { useCallback, useState } from 'react';

export interface VentanaCambioDireccion {
  id: string;
  windowMinutes: number;
  notes: string | null;
  createdAt: string;
  changedByName: string | null;
}

async function handle<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'No se pudo completar la operación.');
  return json.data as T;
}

/** Los minutos para cambiar la dirección y su histórico. La primera fila es la vigente. */
export function useAddressChangeSettings() {
  const [history, setHistory] = useState<VentanaCambioDireccion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setHistory(await handle<VentanaCambioDireccion[]>(await fetch('/api/admin/address-change-settings')));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando el parámetro');
    } finally {
      setLoading(false);
    }
  }, []);

  const guardar = useCallback(
    async (valores: { windowMinutes: number; notes: string }) => {
      await handle(
        await fetch('/api/admin/address-change-settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(valores),
        })
      );
      await fetchSettings();
    },
    [fetchSettings]
  );

  return { history, vigente: history[0] ?? null, loading, error, fetchSettings, guardar };
}
