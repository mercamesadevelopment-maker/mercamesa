/**
 * Parámetro 105 de ZonaPagos, «valor mínimo de fracción»: cuando el comprador
 * divide el pago en varios medios (parámetro 100 = 1), ninguna parte puede ser
 * menor que este valor.
 *
 * ZonaPagos rechaza el pago entero si el 105 es mayor que lo que se cobra
 * («Parametro de configuracion 105 no puede ser mayor al valor a pagar»). Pasaba
 * cuando el saldo a favor dejaba menos de $10.000 por pagar. Por eso el mínimo
 * nunca pasa de lo que se cobra: con un cobro menor, simplemente no se divide.
 *
 * Sin dependencias de Deno: lo prueba Vitest (`lib/payments/zonapagos-fraccion.test.ts`).
 */
export const MINIMO_DE_FRACCION = 10000;

export function valorMinimoDeFraccion(montoACobrar: number): number {
  return Math.max(1, Math.min(MINIMO_DE_FRACCION, Math.floor(montoACobrar)));
}
