/**
 * Reglas de la cancelación de una parte, o de una línea, que comparten el
 * formulario y el servidor. Va aparte de `cancel-store-part.ts` porque ese
 * archivo usa el cliente de servicio y no puede llegar al navegador.
 */

/** Largo mínimo del motivo: lo lee el comprador, así que tiene que decir algo. */
export const MIN_CANCEL_REASON = 10;

/** Estados desde los que el comercio todavía puede decir que no cumple. */
export const CANCELABLE_PART_STATUSES = ['confirmed', 'paid', 'packing', 'at_collection'] as const;

export function isCancelablePartStatus(status: string): boolean {
  return (CANCELABLE_PART_STATUSES as readonly string[]).includes(status);
}

/** Una línea del pedido con lo que ya se devolvió de ella (por cualquier camino). */
export interface LineQuantities {
  id: string;
  quantity: number;
  refunded: number;
}

/** Lo que queda de la línea por despachar. Nunca negativo. */
export function remainingQuantity(line: Pick<LineQuantities, 'quantity' | 'refunded'>): number {
  return Math.max(0, roundQty(line.quantity - line.refunded));
}

/** Las cantidades pueden ser kilos con decimales: se comparan a tres decimales. */
function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Por qué no se puede cancelar esa cantidad, o `null` si sí. */
export function cancelQuantityError(quantity: number, remaining: number): string | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return 'Indica cuánto no tienes de este producto.';
  if (remaining <= 0) return 'Este producto ya se canceló completo.';
  if (roundQty(quantity) > roundQty(remaining)) {
    return `Solo quedan ${remaining} por despachar de este producto: no puedes cancelar más.`;
  }
  return null;
}

/**
 * ¿Con esta cancelación ya no queda nada de la parte por despachar? Entonces no
 * se cancela una línea más sino la parte entera (o el pedido), que devuelve
 * también el domicilio si era lo último.
 */
export function cancelsWholePart(lines: LineQuantities[], orderItemId: string, quantity: number): boolean {
  return lines.every((l) => {
    const queda = remainingQuantity(l);
    return l.id === orderItemId ? roundQty(queda - quantity) <= 0 : queda <= 0;
  });
}
