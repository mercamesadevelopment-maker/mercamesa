import { useCallback, useEffect, useState } from 'react';
import { useSession } from '@/features/auth/session-context';
import { bogotaToday } from '@/lib/accounting/logistics-report';
import { debeMostrarRecordatorio, reminderDateKey, TENDERO_ENTRO_KEY } from '@/lib/sellers/stock-reminder';

/**
 * Si se muestra el recordatorio de precios e inventario: justo después de que el
 * tendero inicia sesión, una vez al día. Un almacenamiento que falla no esconde
 * el recordatorio ni rompe el tablero.
 */
export function useStockReminder() {
  const { profile, hydrated } = useSession();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!hydrated || !profile.id) return;

    let entroAhora = false;
    try {
      entroAhora = sessionStorage.getItem(TENDERO_ENTRO_KEY) === '1';
      sessionStorage.removeItem(TENDERO_ENTRO_KEY);
    } catch {
      // Sin sessionStorage no se sabe si acaba de entrar: no se muestra.
    }

    const hoy = bogotaToday();
    let ultima: string | null = null;
    try {
      ultima = localStorage.getItem(reminderDateKey(profile.id));
    } catch {
      // Sin localStorage se muestra en cada ingreso.
    }

    if (!debeMostrarRecordatorio(entroAhora, ultima, hoy)) return;
    setVisible(true);
    try {
      localStorage.setItem(reminderDateKey(profile.id), hoy);
    } catch {
      // Se mostró; solo que mañana no se sabrá que ya salió hoy.
    }
  }, [hydrated, profile.id]);

  const dismiss = useCallback(() => setVisible(false), []);
  return { visible, dismiss };
}
