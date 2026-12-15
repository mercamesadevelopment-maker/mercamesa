/**
 * Los datos de una cuenta de pago (cuenta bancaria o llave Bre-B), leídos y
 * validados. Puro: sin base ni red.
 *
 * Lo usan el comerciante al registrar su cuenta
 * (`POST /api/stores/[id]/bank-account`) y MercaMesa al corregir un dato de una
 * verificada (`POST /api/admin/bank-accounts/[id]/correct`): las dos tienen que
 * aceptar exactamente lo mismo, porque las dos terminan en el archivo del banco.
 */

import { tipoDeLlave, validarLlave, type TipoLlave } from './breb-key';
import { validateNitCheckDigit } from '@/lib/identification/nit';

/**
 * Códigos de identificación del ARCHIVO del banco (formato por líneas), no los
 * de la plataforma. Solo estos cinco; un NIT de persona natural es `03`.
 */
export const BANK_FILE_DOCUMENT_TYPES = ['01', '02', '03', '04', '05'];

/** Lo que cabe en el campo del archivo donde va la llave. */
export const BREB_KEY_MAX_LENGTH = 17;

/** Una cuenta lista para guardar, con las columnas de `store_bank_accounts`. */
export interface BankAccountData {
  payment_method: 'account' | 'breb';
  breb_key: string | null;
  /** Celular o identificación: el «Tipo llave» del archivo de beneficiarios de BBVA. */
  breb_key_type: TipoLlave | null;
  bank_code: string | null;
  account_kind: string | null;
  account_number: string | null;
  bbva_office_code: string | null;
  holder_document_type: string;
  holder_document_number: string;
  holder_document_dv: string;
  holder_name: string;
  holder_address: string;
  holder_email: string | null;
}

/**
 * Lee el formulario (los nombres en camello que manda la interfaz) y devuelve
 * los datos o el primer error, dicho para quien lo escribe.
 */
export function parseBankAccountInput(body: Record<string, unknown>): { data: BankAccountData } | { error: string } {
  const paymentMethod = body.paymentMethod === 'breb' ? 'breb' : 'account';
  const brebKey = String(body.brebKey ?? '').trim();
  const bankCode = String(body.bankCode ?? '').trim();
  const accountKind = String(body.accountKind ?? '');
  const accountNumber = String(body.accountNumber ?? '').replace(/\D/g, '');
  const bbvaOfficeCode = String(body.bbvaOfficeCode ?? '').replace(/\D/g, '');
  const documentType = String(body.holderDocumentType ?? '').trim();
  const documentNumber = String(body.holderDocumentNumber ?? '').replace(/\D/g, '');
  const documentDv = String(body.holderDocumentDv ?? '0').trim();
  const holderName = String(body.holderName ?? '').trim();
  const holderAddress = String(body.holderAddress ?? '').trim();
  const holderEmail = String(body.holderEmail ?? '').trim();

  // El tipo de la llave lo elige el comercio; si no llega (la corrección del admin),
  // se deduce de la llave, como en las cuentas de antes de pedirlo.
  const brebKeyType =
    body.brebKeyType === 'celular' || body.brebKeyType === 'identificacion'
      ? body.brebKeyType
      : tipoDeLlave({ brebKey, holderDocumentNumber: documentNumber });

  if (paymentMethod === 'breb') {
    // BBVA solo inscribe llaves de celular o de identificación, en números
    // (`lib/payouts/bbva-beneficiary-file.ts`): un correo o un alias no se puede pagar.
    const llaveError = validarLlave(brebKeyType, brebKey);
    if (llaveError) return { error: llaveError };
  } else {
    if (!/^\d{4}$/.test(bankCode)) return { error: 'Selecciona el banco.' };
    if (!['checking', 'savings'].includes(accountKind)) {
      return { error: 'Indica si la cuenta es corriente o de ahorros.' };
    }
    if (!accountNumber) return { error: 'Escribe el número de la cuenta.' };
    // Una cuenta BBVA se escribe en el archivo como oficina + tipo + los seis
    // dígitos finales. Sin la oficina la línea queda incompleta y no hay de
    // dónde deducirla.
    if (bankCode === '0013' && !/^\d{3,4}$/.test(bbvaOfficeCode)) {
      return { error: 'Para una cuenta BBVA hace falta el código de oficina (3 o 4 dígitos).' };
    }
    if (bankCode === '0013' && accountNumber.length < 6) {
      return { error: 'El número de la cuenta BBVA parece incompleto.' };
    }
  }

  if (!BANK_FILE_DOCUMENT_TYPES.includes(documentType)) {
    return { error: 'Selecciona el tipo de documento del titular.' };
  }
  if (!documentNumber) return { error: 'Escribe el documento del titular de la cuenta.' };

  // El dígito de verificación solo lo tiene el NIT ('03'). El banco lo recalcula
  // y rechaza la línea si no corresponde, así que se comprueba aquí y no el día
  // de la dispersión.
  if (documentType === '03') {
    const dvError = validateNitCheckDigit(documentNumber, documentDv);
    if (dvError) return { error: dvError };
  }

  if (!holderName) return { error: 'Escribe el nombre del titular, tal como figura en el banco.' };
  // Obligatoria en cada línea del archivo del banco.
  if (!holderAddress) return { error: 'Escribe la dirección del titular. Basta con la ciudad.' };

  return {
    data: {
      payment_method: paymentMethod,
      // Lo que no corresponde al método elegido se guarda vacío, para que la
      // fila no diga dos cosas distintas sobre a dónde va la plata.
      breb_key: paymentMethod === 'breb' ? brebKey : null,
      breb_key_type: paymentMethod === 'breb' ? brebKeyType : null,
      bank_code: paymentMethod === 'account' ? bankCode : null,
      account_kind: paymentMethod === 'account' ? accountKind : null,
      account_number: paymentMethod === 'account' ? accountNumber : null,
      bbva_office_code: paymentMethod === 'account' && bankCode === '0013' ? bbvaOfficeCode : null,
      holder_document_type: documentType,
      holder_document_number: documentNumber,
      holder_document_dv: documentType === '03' ? documentDv : '0',
      holder_name: holderName,
      holder_address: holderAddress,
      holder_email: holderEmail || null,
    },
  };
}

/** Qué cambió entre dos cuentas, para el aviso al comercio: «número de la cuenta», «titular». */
export function changedBankFields(antes: Partial<BankAccountData>, despues: BankAccountData): string[] {
  const nombres: [keyof BankAccountData, string][] = [
    ['payment_method', 'forma de pago'],
    ['breb_key', 'llave Bre-B'],
    ['breb_key_type', 'tipo de llave'],
    ['bank_code', 'banco'],
    ['account_kind', 'tipo de cuenta'],
    ['account_number', 'número de la cuenta'],
    ['bbva_office_code', 'oficina BBVA'],
    ['holder_document_type', 'tipo de documento del titular'],
    ['holder_document_number', 'documento del titular'],
    ['holder_document_dv', 'dígito de verificación'],
    ['holder_name', 'nombre del titular'],
    ['holder_address', 'dirección del titular'],
    ['holder_email', 'correo del titular'],
  ];
  return nombres.filter(([k]) => (antes[k] ?? null) !== (despues[k] ?? null)).map(([, n]) => n);
}
