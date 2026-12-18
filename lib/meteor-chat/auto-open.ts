/**
 * El chat de Carolina se abre solo la primera vez que la persona entra en el día
 * (hora de Colombia) a Plazas o a su tablero, para que sepa que está ahí. Una vez
 * por usuario, día y navegador; nunca encima de un recorrido guiado.
 */

export const autoOpenKey = (userId: string) => `mm:carolina-abierta:${userId}`;

/**
 * @param ultimaFecha        el día (`YYYY-MM-DD`) en que ya se abrió sola, o null
 * @param hoyColombia        el día de hoy en Colombia (`bogotaToday()`)
 * @param recorridoPendiente hay un recorrido guiado esperando o en pantalla
 */
export function debeAbrirCarolina(
  ultimaFecha: string | null,
  hoyColombia: string,
  recorridoPendiente: boolean,
): boolean {
  return !recorridoPendiente && ultimaFecha !== hoyColombia;
}
