import type { PlatformStatus } from '@/lib/platform/platform-status';

/** El estado público de la plataforma, más si quien pregunta puede apagarla o encenderla. */
export type PlatformStatusView = PlatformStatus & { canManage: boolean };

export async function fetchPlatformStatus(): Promise<PlatformStatusView> {
  const res = await fetch('/api/platform/status', { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'No se pudo consultar el estado de la plataforma.');
  return json.data as PlatformStatusView;
}

/** Avisa a las pantallas abiertas que la plataforma se apagó o se encendió desde esta pestaña. */
export const PLATFORM_STATUS_CHANGED = 'mercamesa:platform-status-changed';

export function announcePlatformStatusChanged() {
  window.dispatchEvent(new Event(PLATFORM_STATUS_CHANGED));
}
