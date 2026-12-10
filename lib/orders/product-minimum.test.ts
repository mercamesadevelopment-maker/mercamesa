import { describe, expect, it } from 'vitest';
import {
  exemptFromOrderMinimum,
  initialQty,
  minQtyOf,
  productMinQty,
  productMinimumMessage,
  productMinimumShortfalls,
  visibleMinQty,
} from './product-minimum';

describe('minQtyOf: la cantidad mínima de un producto', () => {
  it('0, 1, null o basura no son mínimo', () => {
    for (const v of [0, 1, null, undefined, '', 'abc', -3, '1.000']) expect(minQtyOf(v as any)).toBe(1);
    expect(visibleMinQty(1)).toBeNull();
  });

  it('20 es 20 y un decimal sube al entero siguiente', () => {
    expect(minQtyOf('20.000')).toBe(20);
    expect(minQtyOf(2.5)).toBe(3);
    expect(visibleMinQty(20)).toBe(20);
  });
});

describe('productMinQty: «Mín. mayorista» también es mínimo', () => {
  it('Guarapazo puso 20 en «Mín. mayorista» y 1 en el mínimo por pedido: el mínimo es 20', () => {
    expect(productMinQty('1.000', '20.000')).toBe(20);
  });

  it('manda el mayor de los dos; sin ninguno no hay mínimo', () => {
    expect(productMinQty(30, 20)).toBe(30);
    expect(productMinQty(null, null)).toBe(1);
    expect(productMinQty(1, undefined)).toBe(1);
  });
});

describe('exemptFromOrderMinimum: el valor mínimo de MercaMesa', () => {
  it('un pedido con un producto de mínimo propio no lo pide', () => {
    expect(exemptFromOrderMinimum([{ minQty: 20 }, { minQty: 1 }])).toBe(true);
  });

  it('un pedido sin mínimos propios sí lo pide', () => {
    expect(exemptFromOrderMinimum([{ minQty: 1 }, { minQty: 1 }])).toBe(false);
    expect(exemptFromOrderMinimum([])).toBe(false);
  });
});

describe('initialQty: con cuánto entra a la canasta', () => {
  it('entra con su mínimo', () => {
    expect(initialQty(20, 100)).toBe(20);
    expect(initialQty(1, 5)).toBe(1);
  });

  it('si las existencias o la oferta no alcanzan el mínimo, no entra', () => {
    expect(initialQty(20, 12)).toBeNull();
    expect(initialQty(1, 0)).toBeNull();
  });
});

describe('productMinimumShortfalls: cada producto llega a su mínimo', () => {
  const linea = (name: string, quantity: number, minQty: number) => ({ name, storeName: 'Guarapazo', quantity, minQty, unit: 'kg' });

  it('20 de yuca y 20 de papa pasan; 5 de papa no', () => {
    expect(productMinimumShortfalls([linea('Yuca', 20, 20), linea('Papa', 25, 20)])).toEqual([]);
    const faltan = productMinimumShortfalls([linea('Yuca', 20, 20), linea('Papa', 5, 20), linea('Limón', 1, 1)]);
    expect(faltan.map((f) => f.name)).toEqual(['Papa']);
    expect(productMinimumMessage(faltan)).toBe('Papa de Guarapazo se vende desde 20 kg (llevas 5 kg).');
  });
});

describe('assertProductMinimums: el servidor no deja pedir menos del mínimo', () => {
  it('rechaza con below_product_minimum y dice qué producto', async () => {
    const { assertProductMinimums, OrderDraftError } = await import('./build-order-draft');
    const draft = {
      productMinimums: [
        { name: 'Yuca', storeName: 'Guarapazo', quantity: 20, minQty: 20, unit: 'kg' },
        { name: 'Papa', storeName: 'Guarapazo', quantity: 5, minQty: 20, unit: 'kg' },
      ],
    };
    let error: unknown;
    try {
      assertProductMinimums(draft);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(OrderDraftError);
    expect((error as InstanceType<typeof OrderDraftError>).code).toBe('below_product_minimum');
    expect((error as Error).message).toContain('Papa de Guarapazo se vende desde 20 kg');
    expect(() => assertProductMinimums({ productMinimums: [draft.productMinimums[0]] })).not.toThrow();
  });
});

describe('assertMinimumPurchase: 20 kg de ajo a $500 no piden los $12.000', () => {
  it('con un producto de mínimo propio cumplido, no consulta ni exige el valor de MercaMesa', async () => {
    const { assertMinimumPurchase } = await import('./build-order-draft');
    // Si llegara a leer el valor mínimo, esta base falla.
    const base = { from: () => { throw new Error('no debía leer el valor mínimo'); } } as any;
    const draft = {
      productsSubtotal: 5000,
      productMinimums: [{ name: 'Ajo', storeName: 'Guarapazo', quantity: 20, minQty: 20, unit: 'lb' }],
    } as any;
    await expect(assertMinimumPurchase(base, draft)).resolves.toBeUndefined();
  });
});
