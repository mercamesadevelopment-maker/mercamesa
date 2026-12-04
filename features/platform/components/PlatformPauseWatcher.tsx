'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Power } from 'lucide-react';
import { PAUSE_PAGE } from '@/lib/platform/pause-rules';
import { usePlatformStatus } from '../hooks/use-platform-status';

/**
 * Para quien ya tenía la app abierta cuando se apagó la plataforma.
 *
 * - Si no es superadmin, lo lleva a la pantalla de pausa. Con una navegación
 *   completa: así pasa por el proxy, que decide con el estado del servidor.
 * - Al superadmin le muestra una franja que le recuerda que solo él ve la app.
 */
export function PlatformPauseWatcher({ enabled }: { enabled: boolean }) {
  const { status } = usePlatformStatus(enabled);
  const fuera = Boolean(status?.paused && !status.canManage);

  useEffect(() => {
    if (fuera) window.location.replace(PAUSE_PAGE);
  }, [fuera]);

  if (!status?.paused || !status.canManage) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-r px-4 py-2 text-center text-xs font-bold text-white">
      <Power className="h-3.5 w-3.5" aria-hidden />
      <span>La plataforma está en pausa: solo la ve el superadmin.</span>
      <Link href="/admin/settings?tab=platform" className="underline underline-offset-2">
        Reactivar
      </Link>
    </div>
  );
}
