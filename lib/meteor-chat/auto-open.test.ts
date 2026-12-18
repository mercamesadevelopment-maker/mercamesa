import { describe, expect, it } from 'vitest';
import { autoOpenKey, debeAbrirCarolina } from './auto-open';

describe('debeAbrirCarolina', () => {
  it('la primera vez del día se abre', () => {
    expect(debeAbrirCarolina(null, '2026-12-18', false, false)).toBe(true);
    expect(debeAbrirCarolina('2026-12-17', '2026-12-18', false, false)).toBe(true);
  });

  it('el mismo día no vuelve a abrirse', () => {
    expect(debeAbrirCarolina('2026-12-18', '2026-12-18', false, false)).toBe(false);
  });

  it('con un recorrido pendiente espera', () => {
    expect(debeAbrirCarolina(null, '2026-12-18', true, false)).toBe(false);
  });

  it('en celular nunca se abre sola', () => {
    expect(debeAbrirCarolina(null, '2026-12-18', false, true)).toBe(false);
    expect(debeAbrirCarolina('2026-12-17', '2026-12-18', false, true)).toBe(false);
  });

  it('la marca es por usuario', () => {
    expect(autoOpenKey('a')).not.toBe(autoOpenKey('b'));
  });
});
