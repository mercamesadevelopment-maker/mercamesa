/**
 * El pago de prueba: antes de pagarle sus pedidos a un comercio, se le envía un
 * monto pequeño para comprobar que su cuenta recibe. Puro, sin base.
 *
 * Una cuenta está validada cuando tiene alguna línea de dispersión pagada, sea
 * de prueba o normal: si ya recibió plata, no hace falta probarla. Una cuenta
 * corregida es una fila nueva, así que vuelve a necesitar su prueba.
 */

export type EstadoDePrueba = 'validada' | 'pendiente' | 'fallida' | 'sin_prueba';

/** Una línea de dispersión de la cuenta, con el estado de su dispersión. */
export interface LineaDeCuenta {
  isTest: boolean;
  paidAt: string | null;
  failedAt: string | null;
  payoutStatus: string;
}

export function estadoDePrueba(lineas: LineaDeCuenta[]): EstadoDePrueba {
  if (lineas.some((l) => l.paidAt)) return 'validada';
  // Viva: en un borrador o en una aprobada, sin marcar. La de una cancelada se borra con ella.
  if (lineas.some((l) => l.isTest && !l.failedAt && l.payoutStatus !== 'cancelled')) return 'pendiente';
  if (lineas.some((l) => l.isTest && l.failedAt)) return 'fallida';
  return 'sin_prueba';
}

/** A quién se le envía prueba: a la que no la tiene, o a la que falló y el comercio no ha cambiado. */
export function necesitaPrueba(estado: EstadoDePrueba): boolean {
  return estado === 'sin_prueba' || estado === 'fallida';
}

/**
 * Si se le puede mandar la prueba ya. Una llave Bre-B sin inscribir en BBVA no:
 * el banco rechazaría el pago. Primero se inscribe (Dispersiones → Beneficiarios
 * Bre-B) y después recibe su prueba.
 */
export function listaParaPrueba(cuenta: { estado: EstadoDePrueba; llaveInscrita: boolean }): boolean {
  return necesitaPrueba(cuenta.estado) && cuenta.llaveInscrita;
}

export const ESTADO_DE_PRUEBA_LABEL: Record<EstadoDePrueba, string> = {
  validada: 'Validada',
  pendiente: 'Prueba en curso',
  fallida: 'La prueba no llegó',
  sin_prueba: 'Sin prueba',
};
