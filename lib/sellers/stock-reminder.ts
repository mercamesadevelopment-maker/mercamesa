/**
 * El recordatorio al tendero de tener precios e inventario al día: sale en su
 * tablero justo después de iniciar sesión, y una sola vez al día (en hora de
 * Colombia) por navegador.
 *
 * `LoginModal` deja la marca `TENDERO_ENTRO_KEY` en `sessionStorage` al entrar
 * como tendero; el tablero la consume y guarda el día en `localStorage`.
 */

export const TENDERO_ENTRO_KEY = 'mm:tendero-entro';

export const reminderDateKey = (userId: string) => `mm:recordatorio-precios:${userId}`;

/**
 * @param entroAhora   si viene de iniciar sesión (no de recargar la página)
 * @param ultimaFecha  el día (`YYYY-MM-DD`) en que ya se mostró, o null
 * @param hoyColombia  el día de hoy en Colombia (`bogotaToday()`)
 */
export function debeMostrarRecordatorio(entroAhora: boolean, ultimaFecha: string | null, hoyColombia: string): boolean {
  return entroAhora && ultimaFecha !== hoyColombia;
}
