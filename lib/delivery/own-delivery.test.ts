import { describe, expect, it } from 'vitest';
import {
  deliveryCityOf,
  ownDeliveryCharge,
  ownDeliveryFieldsFrom,
  payoutDeliveryAmount,
  sameDeliveryCity,
  storeDeliveryFeeLabel,
  storeDeliveryOf,
  validateOwnDelivery,
} from './own-delivery';

describe('storeDeliveryOf', () => {
  it('sin domiciliario propio entrega Pibox', () => {
    expect(storeDeliveryOf({ own_delivery: false, own_delivery_fee: 5000 })).toBeNull();
    expect(storeDeliveryOf(null)).toBeNull();
  });
  it('con domiciliario propio: valor y quién cobra', () => {
    expect(storeDeliveryOf({ own_delivery: true, own_delivery_fee: '5000.00', own_delivery_collection: 'mercamesa' })).toEqual({
      fee: 5000,
      collection: 'mercamesa',
    });
    expect(storeDeliveryOf({ own_delivery: true, own_delivery_fee: null, own_delivery_collection: 'x' })).toEqual({
      fee: 0,
      collection: 'outside',
    });
  });
});

describe('ownDeliveryCharge', () => {
  it('por MercaMesa suma al total; por fuera se paga al recibir', () => {
    expect(ownDeliveryCharge({ fee: 5000, collection: 'mercamesa' })).toEqual({ inTotal: 5000, payOnDelivery: 0 });
    expect(ownDeliveryCharge({ fee: 5000, collection: 'outside' })).toEqual({ inTotal: 0, payOnDelivery: 5000 });
    expect(ownDeliveryCharge(null)).toEqual({ inTotal: 0, payOnDelivery: 0 });
  });
});

describe('payoutDeliveryAmount', () => {
  it('solo se le paga al comercio lo que el comprador pagó con el pedido', () => {
    expect(payoutDeliveryAmount({ delivery_mode: 'store', store_delivery_fee: '5000', store_delivery_collection: 'mercamesa' })).toBe(5000);
    expect(payoutDeliveryAmount({ delivery_mode: 'store', store_delivery_fee: 5000, store_delivery_collection: 'outside' })).toBe(0);
    expect(payoutDeliveryAmount({ delivery_mode: 'pibox', store_delivery_fee: null, store_delivery_collection: null })).toBe(0);
  });
});

describe('validateOwnDelivery', () => {
  it('acepta un valor entero, cero incluido', () => {
    expect(validateOwnDelivery({ own_delivery: true, own_delivery_fee: 0, own_delivery_collection: 'outside' })).toEqual({
      value: { own_delivery: true, own_delivery_fee: 0, own_delivery_collection: 'outside' },
    });
  });
  it('rechaza negativos, decimales, de más y colecciones raras', () => {
    expect('error' in validateOwnDelivery({ own_delivery: true, own_delivery_fee: -1 })).toBe(true);
    expect('error' in validateOwnDelivery({ own_delivery: true, own_delivery_fee: 1500.5 })).toBe(true);
    expect('error' in validateOwnDelivery({ own_delivery: true, own_delivery_fee: 999999 })).toBe(true);
    expect('error' in validateOwnDelivery({ own_delivery: true, own_delivery_fee: 1000, own_delivery_collection: 'pibox' })).toBe(true);
  });
  it('si el formulario no manda la sección, no se toca', () => {
    expect(ownDeliveryFieldsFrom({ name: 'x' })).toBeNull();
  });
});

describe('cobertura por ciudad', () => {
  it('con dirección propia, la ciudad del comercio; si no, la de su plaza', () => {
    expect(deliveryCityOf({ address: 'Cra 1', city: 'Envigado', marketplaces: { city: 'Medellín' } })).toBe('Envigado');
    expect(deliveryCityOf({ address: '', city: 'Envigado', marketplaces: { city: 'Medellín' } })).toBe('Medellín');
    expect(deliveryCityOf({ address: null, city: null, marketplaces: null })).toBeNull();
  });
  it('misma ciudad sin importar tildes ni mayúsculas', () => {
    expect(sameDeliveryCity('MEDELLIN', 'Medellín')).toBe(true);
    expect(sameDeliveryCity('Bello', 'Medellín')).toBe(false);
    expect(sameDeliveryCity('Medellín', null)).toBe(false);
  });
});

it('storeDeliveryFeeLabel: cero es gratis', () => {
  expect(storeDeliveryFeeLabel(0)).toBe('Gratis');
});
