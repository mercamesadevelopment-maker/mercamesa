import { describe, expect, it } from 'vitest';
import { valorMinimoDeFraccion } from '../../supabase/functions/_shared/zonapagos-fraccion';

describe('valorMinimoDeFraccion (parámetro 105 de ZonaPagos)', () => {
  it('nunca supera lo que se cobra: $51.229 menos $42.045 de saldo deja $9.184', () => {
    // El caso que ZonaPagos rechazaba con «Parametro de configuracion 105 no puede ser mayor al valor a pagar».
    expect(valorMinimoDeFraccion(51229 - 42045)).toBe(9184);
  });

  it('deja $10.000 cuando el cobro es mayor', () => {
    expect(valorMinimoDeFraccion(10000)).toBe(10000);
    expect(valorMinimoDeFraccion(250000)).toBe(10000);
  });

  it('es un entero', () => {
    expect(valorMinimoDeFraccion(9184.6)).toBe(9184);
  });
});
