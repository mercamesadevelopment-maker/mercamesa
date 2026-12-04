'use client';

import { useCallback, useState } from 'react';
import type { PauseHistoryEntry } from '@/lib/platform/platform-status';
import { announcePlatformStatusChanged } from '@/features/platform/services/platform.service';

export interface PauseForm {
  reason: string;
  publicMessage: string;
  /** ISO, o vacío si no hay fecha estimada. */
  expectedBackAt: string;
  internalNote: string;
}

async function handle<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'No se pudo completar la operación.');
  return json.data as T;
}

/** El historial de la pausa y las acciones de apagar y encender. La primera fila es la vigente. */
export function usePlatformPause() {
  const [history, setHistory] = useState<PauseHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setHistory(await handle<PauseHistoryEntry[]>(await fetch('/api/admin/platform-status', { cache: 'no-store' })));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando el estado de la plataforma');
    } finally {
      setLoading(false);
    }
  }, []);

  const enviar = useCallback(
    async (body: Record<string, unknown>) => {
      await handle(
        await fetch('/api/admin/platform-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      );
      await fetchHistory();
      // La franja del superadmin en el shell se actualiza sin esperar el sondeo.
      announcePlatformStatusChanged();
    },
    [fetchHistory]
  );

  const pausar = useCallback((form: PauseForm) => enviar({ action: 'pause', ...form }), [enviar]);
  const reactivar = useCallback((internalNote: string) => enviar({ action: 'resume', internalNote }), [enviar]);

  const vigente = history[0] ?? null;
  return { history, vigente, paused: Boolean(vigente?.paused), loading, error, fetchHistory, pausar, reactivar };
}
