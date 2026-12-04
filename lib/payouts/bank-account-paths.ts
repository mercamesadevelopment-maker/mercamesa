/**
 * Dónde ve el comerciante la cuenta bancaria de un comercio: el enlace del aviso
 * y del correo de una revisión. Lleva el comercio, porque quien maneja varios
 * tiene que caer en el que le revisaron.
 */
export function sellerBankAccountPath(storeId?: string | null): string {
  return storeId ? `/seller/settings?tab=bank&store=${encodeURIComponent(storeId)}` : '/seller/settings?tab=bank';
}
