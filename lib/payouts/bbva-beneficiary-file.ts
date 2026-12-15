/**
 * El archivo de BBVA para crear o eliminar beneficiarios con llave Bre-B.
 *
 * Función pura, como `bbva-flat-file.ts`. Para pagar por llave, la llave tiene
 * que estar inscrita como beneficiario antes; este archivo la inscribe (Activo)
 * o la da de baja (Inactivo). Una línea por llave, 92 caracteres, posicional y
 * con un `;` fijo después de cada campo:
 *
 *   1–15   Número de identificación (N)      16 ;
 *   17–18  Tipo de identificación (N)        19 ;
 *   20–55  Nombres y apellidos (A)           56 ;
 *   57     Tipo llave: 7 celular, 8 identificación   58 ;
 *   59–75  Llave (N, máximo 15 números)      76 ;
 *   77–91  Estado: Activo / Inactivo         92 ;
 *
 * El banco no entregó un archivo de ejemplo. Lo que la tabla no dice y se supuso
 * (si el banco dice otra cosa, se cambia aquí y en sus pruebas):
 *   1. El número de identificación va SIN dígito de verificación (el NIT
 *      incluido): el campo dice «Número de identificación» y no hay campo de DV.
 *   2. «Estado» es numérico en la tabla pero su valor es una palabra: se escribe
 *      como alfanumérico, a la izquierda con espacios a la derecha.
 *   3. La llave, numérica, a la derecha con ceros a la izquierda.
 *   4. Saltos de línea CRLF con uno al final, como el archivo de pagos.
 */

import { FlatFileError, padA, padN } from './bbva-flat-file';
import { LARGO_MAXIMO_LLAVE_NUMERICA, type TipoLlave } from './breb-key';

export const LARGO_LINEA_BENEFICIARIO = 92;

/** Los tipos de identificación de la tabla. */
const TIPOS_IDENTIFICACION = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '0V'];

const TIPO_LLAVE: Record<TipoLlave, string> = { celular: '7', identificacion: '8' };

export interface BeneficiarioLlave {
  documentType: string;
  documentNumber: string;
  name: string;
  keyType: TipoLlave;
  key: string;
  /** Activo da de alta la llave; Inactivo la da de baja. */
  active: boolean;
}

/**
 * El nombre sin los caracteres que la tabla prohíbe: ñ , . - { } + ' ¿ ! " _ ; : ] [
 * La ñ pasa a n (y las tildes a ASCII en `padA`); los demás se quitan, y los
 * espacios que queden dobles se juntan.
 */
export function nombreLimpio(nombre: string): string {
  return nombre
    .replace(/ñ/g, 'n')
    .replace(/Ñ/g, 'N')
    .replace(/[,.\-{}+'¿!"_;:\][]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function lineaBeneficiario(b: BeneficiarioLlave): string {
  const tipoDoc = String(b.documentType ?? '').trim().toUpperCase();
  if (!TIPOS_IDENTIFICACION.includes(tipoDoc)) {
    throw new FlatFileError(`"${b.name}" tiene un tipo de documento (${b.documentType}) que el archivo no acepta.`);
  }
  const numero = String(b.documentNumber ?? '').trim();
  if (!/^\d+$/.test(numero)) {
    throw new FlatFileError(`El documento de "${b.name}" tiene caracteres que no son números.`);
  }
  const llave = String(b.key ?? '').trim();
  if (!/^\d+$/.test(llave) || llave.length > LARGO_MAXIMO_LLAVE_NUMERICA) {
    throw new FlatFileError(
      `La llave de "${b.name}" debe ser solo números, máximo ${LARGO_MAXIMO_LLAVE_NUMERICA}.`
    );
  }
  const nombre = nombreLimpio(b.name);
  if (!nombre) throw new FlatFileError('Un beneficiario no tiene nombre.');

  const linea =
    padN(numero, 15) + ';' +
    padA(tipoDoc, 2) + ';' +
    padA(nombre, 36) + ';' +
    TIPO_LLAVE[b.keyType] + ';' +
    padN(llave, 17) + ';' +
    padA(b.active ? 'Activo' : 'Inactivo', 15) + ';';

  if (linea.length !== LARGO_LINEA_BENEFICIARIO) {
    throw new FlatFileError(`La línea de "${b.name}" mide ${linea.length} y debería medir ${LARGO_LINEA_BENEFICIARIO}.`);
  }
  return linea;
}

export function construirArchivoBeneficiarios(beneficiarios: BeneficiarioLlave[]): string {
  if (beneficiarios.length === 0) {
    throw new FlatFileError('No hay llaves por inscribir ni por retirar.');
  }
  return beneficiarios.map(lineaBeneficiario).join('\r\n') + '\r\n';
}

export function nombreArchivoBeneficiarios(consecutive: number): string {
  if (consecutive > 99999) {
    throw new FlatFileError('El consecutivo del archivo de beneficiarios pasó de 99999.');
  }
  return `BENEFICIARIOS_${String(consecutive).padStart(5, '0')}.txt`;
}
