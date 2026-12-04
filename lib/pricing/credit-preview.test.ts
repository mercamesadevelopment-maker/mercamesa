import { describe, expect, it } from 'vitest';
import { creditPreview, creditRequested } from './credit-preview';
import { montoACobrar } from '../../supabase/functions/_shared/zonapagos-cobro';

describe('creditPreview: lo que la canasta muestra antes de pagar', () => {
  it('sin saldo se paga el total', () => {
    expect(creditPreview(51229, 0, true)).toEqual({ creditToApply: 0, totalToPay: 51229 });
  });

  it('con saldo parcial se paga el resto', () => {
    expect(creditPreview(51229, 42045, true)).toEqual({ creditToApply: 42045, totalToPay: 9184 });
  });

  it('con saldo de más se usa solo el total y no queda nada por pagar', () => {
    expect(creditPreview(30000, 50000, true)).toEqual({ creditToApply: 30000, totalToPay: 0 });
  });

  it('sin marcar «usar mi saldo» se paga el total', () => {
    expect(creditPreview(30000, 50000, false)).toEqual({ creditToApply: 0, totalToPay: 30000 });
  });

  it('lo que ve el comprador es lo que cobra la pasarela', () => {
    // La base aparta least(saldo, total) y la pasarela cobra total - credit_applied.
    for (const [total, saldo] of [
      [51229, 42045],
      [80000, 0],
      [12500.5, 2000],
      [30000, 50000],
    ]) {
      const { creditToApply, totalToPay } = creditPreview(total, saldo, true);
      expect(montoACobrar({ total, credit_applied: creditToApply })).toBe(totalToPay);
    }
  });

  it('pide el saldo aunque el disponible sea 0: puede estar apartado en el pedido que se reintenta', () => {
    expect(creditRequested(true)).toBe(true);
    expect(creditRequested(false)).toBe(false);
  });
});
