/**
 * La llave Bre-B de una tienda y su tipo.
 *
 * El archivo de beneficiarios de BBVA solo acepta dos tipos de llave —celular (7)
 * e identificación (8)— y la llave solo con números, hasta 15. Funciones puras.
 */

export type TipoLlave = 'celular' | 'identificacion';

export const LARGO_MAXIMO_LLAVE_NUMERICA = 15;

const CELULAR = /^3\d{9}$/;

/** Lo que valida la llave al registrarla. Devuelve el error o `null`. */
export function validarLlave(tipo: unknown, llave: string): string | null {
  if (tipo !== 'celular' && tipo !== 'identificacion') {
    return 'Indica si tu llave Bre-B es tu celular o tu cédula.';
  }
  if (!llave) return 'Escribe tu llave Bre-B.';
  if (!/^\d+$/.test(llave)) {
    return 'La llave Bre-B solo puede tener números: tu celular o tu número de cédula.';
  }
  if (tipo === 'celular' && !CELULAR.test(llave)) {
    return 'El celular debe tener 10 dígitos y empezar por 3.';
  }
  if (llave.length > LARGO_MAXIMO_LLAVE_NUMERICA) {
    return `La llave puede tener máximo ${LARGO_MAXIMO_LLAVE_NUMERICA} dígitos.`;
  }
  return null;
}

export type EstadoInscripcion = 'por_inscribir' | 'enviada' | 'inscrita' | 'por_retirar' | 'retirada';

/**
 * En qué va la inscripción de la llave en el banco. La base no rellenó las cuentas
 * de antes: una llave verificada y vigente sin estado está por inscribir.
 * `null` para una cuenta bancaria (no se inscribe) o una llave que nunca se mandó.
 */
export function estadoInscripcion(cuenta: {
  paymentMethod: string | null;
  status: string | null;
  isCurrent: boolean | null;
  bankBeneficiaryStatus: string | null;
}): EstadoInscripcion | null {
  if (cuenta.paymentMethod !== 'breb') return null;
  if (cuenta.bankBeneficiaryStatus) return cuenta.bankBeneficiaryStatus as EstadoInscripcion;
  return cuenta.status === 'verified' && cuenta.isCurrent ? 'por_inscribir' : null;
}

/** Una cuenta bancaria se paga siempre; una llave, solo si el banco ya la inscribió. */
export function llaveListaParaPagar(cuenta: Parameters<typeof estadoInscripcion>[0]): boolean {
  return cuenta.paymentMethod !== 'breb' || estadoInscripcion(cuenta) === 'inscrita';
}

/**
 * El tipo de la llave de una cuenta: el que se registró o, en las cuentas de
 * antes de pedirlo, el que se deduce. `null` si no se puede saber: esa llave no
 * se puede inscribir y la tienda tiene que registrar otra.
 */
export function tipoDeLlave(cuenta: {
  brebKeyType?: string | null;
  brebKey?: string | null;
  holderDocumentNumber?: string | null;
}): TipoLlave | null {
  if (cuenta.brebKeyType === 'celular' || cuenta.brebKeyType === 'identificacion') return cuenta.brebKeyType;
  const llave = String(cuenta.brebKey ?? '').trim();
  if (!/^\d+$/.test(llave) || llave.length > LARGO_MAXIMO_LLAVE_NUMERICA) return null;
  if (llave === String(cuenta.holderDocumentNumber ?? '').trim()) return 'identificacion';
  if (CELULAR.test(llave)) return 'celular';
  return null;
}
