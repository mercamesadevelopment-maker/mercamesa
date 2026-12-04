'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchPlatformStatus, PLATFORM_STATUS_CHANGED, type PlatformStatusView } from '../services/platform.service';

/** Cada cuánto se vuelve a preguntar, además de al volver a la pestaña. */
const INTERVALO_MS = 60_000;

/**
 * El estado de la plataforma, al día: se consulta al montar, cada minuto y cada
 * vez que la pestaña vuelve a estar a la vista, y de una vez cuando el
 * superadmin la apaga o la enciende desde esta misma pestaña. Lo usan la pantalla de pausa
 * (para volver sola cuando se reactiva) y el shell (para sacar a quien tenía
 * una pestaña abierta cuando se apagó).
 */
export function usePlatformStatus(enabled = true) {
  const [status, setStatus] = useState<PlatformStatusView | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await fetchPlatformStatus());
    } catch {
      // Sin respuesta se deja el último estado conocido: una falla de red no
      // debe sacar a nadie ni dejarlo adentro por error.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const id = window.setInterval(refresh, INTERVALO_MS);
    const alVolver = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener(PLATFORM_STATUS_CHANGED, refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener(PLATFORM_STATUS_CHANGED, refresh);
    };
  }, [enabled, refresh]);

  return { status, refresh };
}
