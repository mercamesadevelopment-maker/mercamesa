import { describe, expect, it } from 'vitest';
import {
  cancelQuantityError,
  cancelsWholePart,
  isCancelablePartStatus,
  remainingQuantity,
} from './cancel-part-rules';

describe('remainingQuantity', () => {
  it('resta lo devuelto y no baja de cero', () => {
    expect(remainingQuantity({ quantity: 5, refunded: 2 })).toBe(3);
    expect(remainingQuantity({ quantity: 1.5, refunded: 0.5 })).toBe(1);
    expect(remainingQuantity({ quantity: 2, refunded: 3 })).toBe(0);
  });
});

describe('cancelQuantityError', () => {
  it('acepta hasta lo que queda, con decimales', () => {
    expect(cancelQuantityError(3, 3)).toBeNull();
    expect(cancelQuantityError(0.5, 1.5)).toBeNull();
  });

  it('rechaza cero, negativo o más de lo que queda', () => {
    expect(cancelQuantityError(0, 3)).toMatch(/cuánto/);
    expect(cancelQuantityError(-1, 3)).toMatch(/cuánto/);
    expect(cancelQuantityError(4, 3)).toMatch(/Solo quedan 3/);
    expect(cancelQuantityError(1, 0)).toMatch(/ya se canceló/);
  });
});

describe('cancelsWholePart', () => {
  const lines = [
    { id: 'a', quantity: 2, refunded: 0 },
    { id: 'b', quantity: 1, refunded: 0 },
  ];

  it('una línea de varias no cancela la parte', () => {
    expect(cancelsWholePart(lines, 'b', 1)).toBe(false);
  });

  it('parte de la cantidad tampoco', () => {
    expect(cancelsWholePart([{ id: 'a', quantity: 2, refunded: 0 }], 'a', 1)).toBe(false);
  });

  it('la última que quedaba sí', () => {
    expect(cancelsWholePart([{ id: 'a', quantity: 2, refunded: 0 }], 'a', 2)).toBe(true);
    expect(cancelsWholePart([{ id: 'a', quantity: 2, refunded: 2 }, { id: 'b', quantity: 1, refunded: 0 }], 'b', 1)).toBe(true);
  });
});

describe('isCancelablePartStatus', () => {
  it('hasta «Listo Recogida»', () => {
    expect(isCancelablePartStatus('confirmed')).toBe(true);
    expect(isCancelablePartStatus('at_collection')).toBe(true);
    expect(isCancelablePartStatus('dispatched')).toBe(false);
    expect(isCancelablePartStatus('cancelled')).toBe(false);
  });
});
