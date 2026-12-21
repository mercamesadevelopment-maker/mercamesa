import { describe, expect, it } from 'vitest';
import {
  cartPlanSummary,
  itemsFromOrder,
  listNameFromOrder,
  mergeItem,
  ownerFirstName,
  planCartFromList,
  skipReasonLabel,
  validateListName,
  validateQuantity,
  type PlannableItem,
} from './rules';

const item = (over: Partial<PlannableItem> = {}): PlannableItem => ({
  storeProductId: 'sp1',
  name: 'Tomate',
  quantity: 2,
  available: true,
  stock: 10,
  storeId: 's1',
  pickupGroup: 'plaza-1',
  offerMax: null,
  ...over,
});

describe('validateListName', () => {
  it('pide un nombre', () => {
    expect(validateListName('')).not.toBeNull();
    expect(validateListName('   ')).not.toBeNull();
    expect(validateListName(undefined)).not.toBeNull();
  });
  it('limita el largo', () => {
    expect(validateListName('a'.repeat(81))).not.toBeNull();
    expect(validateListName('Mercado del mes')).toBeNull();
  });
});

describe('validateQuantity', () => {
  it('exige mayor que cero', () => {
    expect(validateQuantity(0)).not.toBeNull();
    expect(validateQuantity(-1)).not.toBeNull();
    expect(validateQuantity('abc')).not.toBeNull();
    expect(validateQuantity(null)).not.toBeNull();
    expect(validateQuantity(true)).not.toBeNull();
  });
  it('acepta decimales', () => {
    expect(validateQuantity(0.5)).toBeNull();
    expect(validateQuantity('1.25')).toBeNull();
  });
});

describe('mergeItem', () => {
  it('suma sin errores de coma flotante', () => {
    expect(mergeItem(0.1, 0.2)).toBe(0.3);
    expect(mergeItem(null, 2)).toBe(2);
  });
});

describe('itemsFromOrder', () => {
  it('junta el mismo producto y descarta cantidades inválidas', () => {
    expect(
      itemsFromOrder([
        { store_product_id: 'a', quantity: '1.500' },
        { store_product_id: 'b', quantity: 2 },
        { store_product_id: 'a', quantity: 1 },
        { store_product_id: 'c', quantity: 0 },
      ])
    ).toEqual([
      { storeProductId: 'a', quantity: 2.5 },
      { storeProductId: 'b', quantity: 2 },
    ]);
  });
});

describe('listNameFromOrder', () => {
  it('usa el código del pedido', () => {
    expect(listNameFromOrder('MM-2026-001017')).toBe('Pedido MM-2026-001017');
  });
});

describe('planCartFromList', () => {
  it('sube la cantidad a la mínima del producto y no lo agrega si no hay existencias para ella', () => {
    const plan = planCartFromList(
      [
        item({ storeProductId: 'yuca', name: 'Yuca', quantity: 5, stock: 100, minQty: 20 }),
        item({ storeProductId: 'papa', name: 'Papa', quantity: 25, stock: 100, minQty: 20 }),
        item({ storeProductId: 'arracacha', name: 'Arracacha', quantity: 20, stock: 12, minQty: 20 }),
      ],
      [],
      null,
      9
    );
    expect(plan.add.map((a) => [a.item.name, a.qty])).toEqual([
      ['Yuca', 20],
      ['Papa', 25],
    ]);
    expect(plan.skip).toEqual([{ item: expect.objectContaining({ name: 'Arracacha' }), reason: 'bajo_minimo' }]);
    expect(cartPlanSummary(plan)).toContain('Subieron a su cantidad mínima: Yuca.');
  });

  it('con la canasta vacía, el punto lo pone el primer renglón disponible', () => {
    const plan = planCartFromList(
      [
        item({ storeProductId: 'x', available: false, pickupGroup: 'plaza-2' }),
        item({ storeProductId: 'a' }),
        item({ storeProductId: 'b', storeId: 's2' }),
        item({ storeProductId: 'c', storeId: 's3', pickupGroup: 'plaza-2' }),
      ],
      [],
      null,
      9
    );
    expect(plan.add.map((a) => a.item.storeProductId)).toEqual(['a', 'b']);
    expect(plan.skip.map((s) => [s.item.storeProductId, s.reason])).toEqual([
      ['x', 'no_disponible'],
      ['c', 'otro_punto'],
    ]);
  });

  it('respeta el punto de lo que ya hay en la canasta', () => {
    const plan = planCartFromList([item({ pickupGroup: 'plaza-1' })], ['s9'], 'plaza-2', 9);
    expect(plan.add).toHaveLength(0);
    expect(plan.skip[0].reason).toBe('otro_punto');
  });

  it('un punto desconocido no se mezcla', () => {
    const plan = planCartFromList([item({ pickupGroup: null })], [], null, 9);
    expect(plan.skip[0].reason).toBe('otro_punto');
  });

  it('sin existencias no entra; con pocas, entra recortado', () => {
    const plan = planCartFromList(
      [item({ storeProductId: 'a', stock: 0 }), item({ storeProductId: 'b', quantity: 5, stock: 3 })],
      [],
      null,
      9
    );
    expect(plan.skip.map((s) => s.reason)).toEqual(['sin_stock']);
    expect(plan.add[0].qty).toBe(3);
  });

  it('respeta el máximo por pedido de la oferta', () => {
    const plan = planCartFromList([item({ quantity: 5, stock: 10, offerMax: 2 })], [], null, 9);
    expect(plan.add[0].qty).toBe(2);
  });

  it('no pasa del máximo de comercios por pedido que recibe', () => {
    const plan = planCartFromList(
      [
        item({ storeProductId: 'a', storeId: 't0' }),
        item({ storeProductId: 'b', storeId: 't1' }),
        item({ storeProductId: 'c', storeId: 'nueva', name: 'Queso' }),
      ],
      ['t0'],
      'plaza-1',
      2
    );
    expect(plan.add.map((a) => a.item.storeProductId)).toEqual(['a', 'b']);
    expect(plan.skip[0].reason).toBe('tope_tiendas');
    expect(cartPlanSummary(plan)).toContain('Queso (pasa de 2 comercios)');
  });
});

describe('cartPlanSummary', () => {
  it('cuenta lo agregado y explica lo que no entró', () => {
    const plan = planCartFromList(
      [item({ name: 'Papa' }), item({ storeProductId: 'b', name: 'Queso', stock: 0 })],
      [],
      null,
      9
    );
    expect(cartPlanSummary(plan)).toBe('Se agregó 1 producto. No entraron 1: Queso (sin existencias).');
  });
});

describe('ownerFirstName', () => {
  it('solo el primer nombre', () => {
    expect(ownerFirstName('  Ana María Gómez ')).toBe('Ana');
    expect(ownerFirstName(null)).toBeNull();
  });
});

describe('textos de lo que no pasa a la canasta', () => {
  it('hablan de comercios, no de tiendas ni tenderos', () => {
    const razones = ['no_disponible', 'sin_stock', 'bajo_minimo', 'otro_punto', 'tope_tiendas'] as const;
    for (const r of razones) expect(skipReasonLabel(r, 9)).not.toMatch(/tiend|tender/i);
    expect(skipReasonLabel('tope_tiendas', 9)).toBe('pasa de 9 comercios');
  });
});
