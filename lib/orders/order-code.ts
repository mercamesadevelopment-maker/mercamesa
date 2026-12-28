/**
 * Código visible del pedido, el mismo para comprador, vendedor y admin.
 *
 * El código real lo asigna la base de datos (formato MM-2026-001017-1). El
 * degradado a UUID recortado existe solo por si alguna consulta todavía no
 * selecciona la columna `code`; ningún pedido guardado carece de ella.
 */
export function formatOrderCode(code?: string | null, fallbackId?: string | null): string {
  if (code) return code.toUpperCase();
  if (fallbackId) return `MM-${fallbackId.substring(0, 8).toUpperCase()}`;
  return '—';
}

/**
 * El texto del buscador por número de pedido, listo para un `ilike`: solo
 * dígitos, letras y guiones, sin espacios. `null` si no queda nada.
 * «MM-2026-001113-2», «001113» y «1113» sirven.
 */
export function orderCodeSearchTerm(raw: string | null | undefined): string | null {
  const limpio = (raw ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30);
  return limpio.length > 0 ? limpio : null;
}

/** ¿Alguno de los códigos (de la parte o del pedido) contiene lo buscado? */
export function matchesOrderCode(term: string | null, ...codes: (string | null | undefined)[]): boolean {
  const t = orderCodeSearchTerm(term);
  if (!t) return true;
  return codes.some((c) => !!c && c.toUpperCase().includes(t));
}
