/**
 * La cantidad mínima de cada producto (`store_products.min_order_qty`), en la
 * unidad del producto: un comercio mayorista vende «desde 20 kg» de cada cosa.
 *
 * Puras, sin base: las usan la canasta, el servidor al crear el pedido
 * (`assertMinimumPurchase`), las listas de compras y el MCP.
 */

/**
 * El mínimo que se le exige al comprador. Las cantidades son enteras, así que un
 * mínimo con decimales sube al entero siguiente; 0, 1 o nada es «sin mínimo» (1).
 */
export function minQtyOf(minOrderQty: number | string | null | undefined): number {
  const n = Number(minOrderQty);
  if (!Number.isFinite(n) || n <= 1) return 1;
  return Math.ceil(n);
}

/** Lo que se muestra: el mínimo si lo hay, `null` si es 1. */
export function visibleMinQty(minOrderQty: number | string | null | undefined): number | null {
  const min = minQtyOf(minOrderQty);
  return min > 1 ? min : null;
}

/**
 * Con cuánto entra el producto a la canasta: su mínimo. `null` si el tope (las
 * existencias o el máximo de la oferta) no alcanza el mínimo: no se puede llevar.
 */
export function initialQty(minQty: number, tope: number): number | null {
  const min = Math.max(1, minQty);
  return tope >= min ? min : null;
}

export interface ProductMinimumLine {
  name: string;
  storeName: string;
  quantity: number;
  minQty: number;
  unit: string;
}

/** Las líneas que no llegan a su mínimo. */
export function productMinimumShortfalls<T extends ProductMinimumLine>(lines: T[]): T[] {
  return lines.filter((l) => l.minQty > 1 && l.quantity < l.minQty);
}

/** «20 kg», «3 und». */
export function qtyLabel(qty: number, unit: string): string {
  return `${qty.toLocaleString('es-CO')} ${unit}`;
}

/** «Yuca de Guarapazo se vende desde 20 kg (llevas 5 kg).», una frase por línea. */
export function productMinimumMessage(shortfalls: ProductMinimumLine[]): string {
  return shortfalls
    .map((s) => `${s.name} de ${s.storeName} se vende desde ${qtyLabel(s.minQty, s.unit)} (llevas ${qtyLabel(s.quantity, s.unit)}).`)
    .join(' ');
}
