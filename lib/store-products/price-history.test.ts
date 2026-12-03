import { describe, expect, it } from 'vitest';
import { puedeRevertir } from './price-history-rules';

describe('puedeRevertir', () => {
  const actual = { price: 1200, wholesalePrice: 900 };

  it('se revierte el último cambio del campo si lo guardado sigue siendo lo que dejó', () => {
    expect(puedeRevertir({ id: 'b', field: 'price', newValue: 1200 }, actual, 'b')).toBe(true);
    expect(puedeRevertir({ id: 'w', field: 'wholesale_price', newValue: 900 }, actual, 'w')).toBe(true);
  });

  it('no se revierte un cambio que otro más nuevo ya pisó', () => {
    // a: 1000 → 1100 y b: 1100 → 1200. Deshacer a borraría b sin verse.
    expect(puedeRevertir({ id: 'a', field: 'price', newValue: 1100 }, actual, 'b')).toBe(false);
  });

  it('un cambio viejo que coincide con el valor actual tampoco: solo el último', () => {
    // a: 1000 → 1200, b: 1200 → 1500 y c (reversión de b): 1500 → 1200. Lo guardado es 1200,
    // igual que lo que dejó a, pero a no es el último.
    expect(puedeRevertir({ id: 'a', field: 'price', newValue: 1200 }, actual, 'c')).toBe(false);
    expect(puedeRevertir({ id: 'c', field: 'price', newValue: 1200 }, actual, 'c')).toBe(true);
  });

  it('si alguien cambió el precio por fuera del historial, no se revierte', () => {
    expect(puedeRevertir({ id: 'b', field: 'price', newValue: 1100 }, actual, 'b')).toBe(false);
  });

  it('un mayorista que se vació solo se revierte mientras siga vacío', () => {
    expect(puedeRevertir({ id: 'w', field: 'wholesale_price', newValue: null }, { price: 1200, wholesalePrice: null }, 'w')).toBe(true);
    expect(puedeRevertir({ id: 'w', field: 'wholesale_price', newValue: null }, actual, 'w')).toBe(false);
  });
});
