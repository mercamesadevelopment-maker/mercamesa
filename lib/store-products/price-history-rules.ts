/**
 * Lo puro del historial de precios: tipos, etiquetas y cuándo se puede revertir.
 * Lo usan el servidor (`price-history.ts`) y la interfaz.
 */

export type PriceHistoryField = 'price' | 'wholesale_price';
export type PriceHistoryOrigin = 'panel' | 'tabla' | 'whatsapp' | 'reversion' | 'sistema';

export interface PriceChange {
  id: string;
  field: PriceHistoryField;
  oldValue: number | null;
  newValue: number | null;
  changedByName: string | null;
  origin: PriceHistoryOrigin;
  revertsId: string | null;
  createdAt: string;
  /** Si todavía se puede deshacer (ver `puedeRevertir`). */
  canRevert: boolean;
}

export interface CurrentPrices {
  price: number;
  wholesalePrice: number | null;
}

/**
 * Solo se deshace el último cambio de cada campo, y mientras lo guardado siga
 * siendo lo que ese cambio dejó. Deshacer uno más viejo pisaría lo que vino
 * después sin que se note: primero se revierte el más reciente.
 */
export function puedeRevertir(
  cambio: { id: string; field: PriceHistoryField; newValue: number | null },
  actual: CurrentPrices,
  /** Id del cambio más reciente de ese mismo campo. */
  ultimoDelCampo: string | null
): boolean {
  if (cambio.id !== ultimoDelCampo) return false;
  const valor = cambio.field === 'price' ? actual.price : actual.wholesalePrice;
  return valor === cambio.newValue;
}

/** Para mostrar: «Precio», «Mayorista». */
export const PRICE_FIELD_LABEL: Record<PriceHistoryField, string> = {
  price: 'Precio',
  wholesale_price: 'Mayorista',
};

export const PRICE_ORIGIN_LABEL: Record<PriceHistoryOrigin, string> = {
  panel: 'Editar producto',
  tabla: 'Tabla de precios',
  whatsapp: 'Por WhatsApp',
  reversion: 'Reversión',
  sistema: 'Sistema',
};
