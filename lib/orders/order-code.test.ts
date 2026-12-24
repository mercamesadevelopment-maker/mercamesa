import { describe, expect, it } from 'vitest';
import { matchesOrderCode, orderCodeSearchTerm } from './order-code';

describe('buscar por número de pedido', () => {
  it('deja solo letras, dígitos y guiones, en mayúscula', () => {
    expect(orderCodeSearchTerm(' mm-2026-001113-2 ')).toBe('MM-2026-001113-2');
    // Lo que rompería el filtro `or` de PostgREST no pasa.
    expect(orderCodeSearchTerm('1113),status.eq.x')).toBe('1113STATUSEQX');
    expect(orderCodeSearchTerm('  ')).toBeNull();
    expect(orderCodeSearchTerm(null)).toBeNull();
  });

  it('encuentra por la parte o por la compra', () => {
    expect(matchesOrderCode('1113', 'MM-2026-001113-2', 'MM-2026-001113')).toBe(true);
    expect(matchesOrderCode('001113-2', 'MM-2026-001113-2')).toBe(true);
    expect(matchesOrderCode('001113-3', 'MM-2026-001113-2', 'MM-2026-001113')).toBe(false);
    expect(matchesOrderCode('', 'MM-2026-001113-2')).toBe(true);
  });
});
