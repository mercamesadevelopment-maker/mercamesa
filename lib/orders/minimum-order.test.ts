import { describe, expect, it } from 'vitest';
import {
  effectiveMinimum,
  itemWeightKg,
  minimumMessage,
  minimumShortfalls,
  parseMinimumInput,
  storeMinimumFieldsFrom,
  type StoreMinimum,
} from './minimum-order';

const GLOBAL: StoreMinimum = { price: 20000, weightKg: 1 };

describe('itemWeightKg: solo kg y lb suman peso', () => {
  it('kg cuenta tal cual y lb a la mitad', () => {
    expect(itemWeightKg(2, 'kg')).toBe(2);
    expect(itemWeightKg(3, 'lb')).toBe(1.5);
    expect(itemWeightKg(1, ' KG ')).toBe(1);
  });

  it('«g», unidad, paquete y vacío no suman: muchos «g» son paquetes', () => {
    expect(itemWeightKg(2, 'g')).toBe(0);
    expect(itemWeightKg(5, 'ud')).toBe(0);
    expect(itemWeightKg(5, 'und')).toBe(0);
    expect(itemWeightKg(1, 'paq')).toBe(0);
    expect(itemWeightKg(1, null)).toBe(0);
  });
});

describe('effectiveMinimum: el del comercio o, campo por campo, el de MercaMesa', () => {
  it('sin mínimo propio toma el de MercaMesa', () => {
    const m = effectiveMinimum({ min_order_price: null, min_order_weight_kg: null }, GLOBAL);
    expect(m).toMatchObject({ price: 20000, weightKg: 1, priceSource: 'mercamesa', weightSource: 'mercamesa' });
  });

  it('con mínimo propio usa el suyo', () => {
    const m = effectiveMinimum({ min_order_price: 50000, min_order_weight_kg: 3 }, GLOBAL);
    expect(m).toMatchObject({ price: 50000, weightKg: 3, priceSource: 'comercio', weightSource: 'comercio' });
  });

  it('solo el precio propio: el peso sale de MercaMesa', () => {
    const m = effectiveMinimum({ min_order_price: '35000', min_order_weight_kg: null }, GLOBAL);
    expect(m).toMatchObject({ price: 35000, weightKg: 1, weightSource: 'mercamesa' });
  });

  it('un 0 propio es «sin mínimo», no «el de MercaMesa»', () => {
    const m = effectiveMinimum({ min_order_price: 0, min_order_weight_kg: 0 }, GLOBAL);
    expect(m).toMatchObject({ price: null, weightKg: null, priceSource: 'comercio' });
  });

  it('sin mínimo de MercaMesa ni propio, no exige nada', () => {
    const m = effectiveMinimum({}, { price: null, weightKg: null });
    expect(m).toMatchObject({ price: null, weightKg: null });
  });
});

describe('minimumShortfalls: comercio por comercio', () => {
  const minimos = new Map<string, StoreMinimum>([
    ['a', { price: 30000, weightKg: null }],
    ['b', { price: 20000, weightKg: 2 }],
  ]);

  it('dos comercios, uno cumple y el otro no: falta el que no', () => {
    const f = minimumShortfalls(
      [
        { storeId: 'a', storeName: 'Frutas Don Pepe', subtotal: 45000, weightKg: 0 },
        { storeId: 'b', storeName: 'Carnes La 70', subtotal: 12000, weightKg: 2.5 },
      ],
      minimos
    );
    expect(f).toEqual([
      { storeId: 'b', storeName: 'Carnes La 70', minPrice: 20000, minWeightKg: 2, missingPrice: 8000, missingWeightKg: 0 },
    ]);
  });

  it('no suma entre comercios: lo que sobra en uno no cubre al otro', () => {
    // Entre los dos pasan de $50.000, pero «a» no llega a sus $30.000.
    const f = minimumShortfalls(
      [
        { storeId: 'a', storeName: 'A', subtotal: 29000, weightKg: 0 },
        { storeId: 'b', storeName: 'B', subtotal: 80000, weightKg: 5 },
      ],
      minimos
    );
    expect(f.map((x) => x.storeId)).toEqual(['a']);
    expect(f[0].missingPrice).toBe(1000);
  });

  it('tiene que cumplir los dos: el valor sí y el peso no, falta', () => {
    const f = minimumShortfalls([{ storeId: 'b', storeName: 'B', subtotal: 90000, weightKg: 1.5 }], minimos);
    expect(f[0]).toMatchObject({ missingPrice: 0, missingWeightKg: 0.5 });
  });

  it('justo en el mínimo cumple', () => {
    expect(minimumShortfalls([{ storeId: 'b', storeName: 'B', subtotal: 20000, weightKg: 2 }], minimos)).toEqual([]);
  });

  it('un comercio sin mínimo conocido no exige nada', () => {
    expect(minimumShortfalls([{ storeId: 'z', storeName: 'Z', subtotal: 1, weightKg: 0 }], minimos)).toEqual([]);
  });

  it('el mensaje dice a qué comercio le falta y cuánto', () => {
    const f = minimumShortfalls([{ storeId: 'b', storeName: 'Carnes La 70', subtotal: 15000, weightKg: 0.5 }], minimos);
    expect(minimumMessage(f)).toBe(
      'A Carnes La 70 le faltan $5.000 y 1,5 kg para su pedido mínimo ($20.000 · 2 kg).'
    );
  });
});

describe('lo que escribe el admin o el comerciante', () => {
  it('vacío es null (usa el de MercaMesa) y acepta coma decimal', () => {
    expect(parseMinimumInput('', 'X')).toEqual({ value: null });
    expect(parseMinimumInput(null, 'X')).toEqual({ value: null });
    expect(parseMinimumInput('2,5', 'X')).toEqual({ value: 2.5 });
    expect(parseMinimumInput(30000, 'X')).toEqual({ value: 30000 });
  });

  it('rechaza negativos y texto', () => {
    expect(parseMinimumInput(-1, 'El peso mínimo')).toEqual({ error: 'El peso mínimo debe ser un número mayor o igual a cero.' });
    expect('error' in parseMinimumInput('abc', 'X')).toBe(true);
  });

  it('solo trae los campos que llegaron', () => {
    expect(storeMinimumFieldsFrom({ name: 'x' })).toEqual({ value: {} });
    expect(storeMinimumFieldsFrom({ min_order_price: '30000', min_order_weight_kg: '' })).toEqual({
      value: { min_order_price: 30000, min_order_weight_kg: null },
    });
    expect('error' in storeMinimumFieldsFrom({ min_order_weight_kg: '-2' })).toBe(true);
  });
});
