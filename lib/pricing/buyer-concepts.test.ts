import { describe, expect, it } from 'vitest';
import { buyerInvoiceConcepts } from './buyer-concepts';
import { computeOrderPricing, withStoreDelivery } from './compute-order-pricing';

const settings = {
  serviceCommissionRate: 0.0299,
  messageUnitPrice: 120,
  messagesPerOrder: 6,
  platformCommissionRate: 0.15,
};

describe('buyerInvoiceConcepts', () => {
  it('productos de terceros y domicilio suman el total del pedido', () => {
    const p = computeOrderPricing(50000, 18993, {
      serviceCommissionRate: 0.0299,
      messageUnitPrice: 120,
      messagesPerOrder: 6,
      platformCommissionRate: 0.15,
    });
    const c = buyerInvoiceConcepts(p.productsSubtotal, p.total);
    expect(c.thirdPartyProducts).toBe(50000);
    expect(c.delivery).toBe(p.deliveryFee + p.serviceCommission + p.messagesAmount + p.platformCommission);
    expect(c.thirdPartyProducts + c.delivery).toBe(p.total);
  });

  it('nunca negativos', () => {
    expect(buyerInvoiceConcepts(100, 50)).toEqual({ thirdPartyProducts: 100, delivery: 0, storeDelivery: null });
  });

  it('domicilio del comercio cobrado por MercaMesa: suma al total, sin comisión, y va aparte', () => {
    const base = computeOrderPricing(50000, 0, settings);
    const p = withStoreDelivery(base, { fee: 5000, collection: 'mercamesa' });
    expect(p.total).toBe(base.total + 5000);
    expect(p.platformCommission).toBe(base.platformCommission);
    const c = buyerInvoiceConcepts(p.productsSubtotal, p.total, p.storeDelivery);
    expect(c.delivery).toBe(base.serviceCommission + base.messagesAmount + base.platformCommission);
    expect(c.storeDelivery).toEqual({ fee: 5000, collection: 'mercamesa', inTotal: 5000, payOnDelivery: 0 });
    expect(c.thirdPartyProducts + c.delivery + c.storeDelivery!.inTotal).toBe(p.total);
  });

  it('domicilio del comercio cobrado por fuera: no suma al total, se paga al recibir', () => {
    const base = computeOrderPricing(50000, 0, settings);
    const p = withStoreDelivery(base, { fee: 5000, collection: 'outside' });
    expect(p.total).toBe(base.total);
    const c = buyerInvoiceConcepts(p.productsSubtotal, p.total, p.storeDelivery);
    expect(c.storeDelivery?.payOnDelivery).toBe(5000);
    expect(c.thirdPartyProducts + c.delivery).toBe(p.total);
  });
});
