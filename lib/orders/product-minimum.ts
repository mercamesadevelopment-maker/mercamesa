/**
 * La cantidad mínima de cada producto (`store_products.min_order_qty` o
 * `wholesale_min_qty`, el mayor), en la unidad del producto: un comercio
 * mayorista vende «desde 20 kg» de cada cosa.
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

/**
 * El mínimo de compra de un producto: el mayor entre «Cantidad mínima por pedido»
 * (`min_order_qty`) y «Mín. mayorista» (`wholesale_min_qty`). Es «Mín. mayorista» la
 * columna que el comerciante ve en su tabla, y ahí escribió Guarapazo su «desde 20 kg».
 */
export function productMinQty(
  minOrderQty: number | string | null | undefined,
  wholesaleMinQty: number | string | null | undefined
): number {
  return Math.max(minQtyOf(minOrderQty), minQtyOf(wholesaleMinQty));
}

/**
 * Un pedido con algún producto de mínimo propio (más de 1) no tiene que llegar al
 * valor mínimo de MercaMesa: ese comercio vende por cantidad, no por valor. Lo usan
 * la canasta y el servidor.
 */
export function exemptFromOrderMinimum(lines: { minQty: number }[]): boolean {
  return lines.some((l) => l.minQty > 1);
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
