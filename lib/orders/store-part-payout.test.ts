import { describe, expect, it } from 'vitest';
import { storePartPayout } from './store-part-payout';

const pibox = { delivery_mode: 'pibox' };

describe('storePartPayout', () => {
  it('paga el subtotal de la parte, sin los gastos de MercaMesa', () => {
    // MM-2026-001114: una parte de $269.820 en un pedido de $545.270.
    const r = storePartPayout({
      status: 'confirmed',
      subtotal: 269820,
      items: [{ qty: 1, price: 269820 }],
      order: pibox,
    });
    expect(r).toEqual({ products: 269820, ownDelivery: 0, cancelledProducts: 0, total: 269820 });
  });

  it('suma el domicilio propio cuando MercaMesa lo cobró con el pedido', () => {
    const r = storePartPayout({
      status: 'delivered',
      subtotal: 50000,
      items: [],
      order: { delivery_mode: 'store', store_delivery_fee: '6000', store_delivery_collection: 'mercamesa' },
    });
    expect(r.ownDelivery).toBe(6000);
    expect(r.total).toBe(56000);
  });

  it('no suma el domicilio propio que se cobra al entregar', () => {
    const r = storePartPayout({
      status: 'delivered',
      subtotal: 50000,
      items: [],
      order: { delivery_mode: 'store', store_delivery_fee: 6000, store_delivery_collection: 'outside' },
    });
    expect(r.total).toBe(50000);
  });

  it('descuenta lo cancelado con «No lo tengo»', () => {
    const r = storePartPayout({
      status: 'packing',
      subtotal: 53000,
      items: [
        { qty: 2, cancelledQty: 0, price: 15000 },
        { qty: 3, cancelledQty: 1.5, price: 4000 },
      ],
      order: pibox,
    });
    expect(r.cancelledProducts).toBe(6000);
    expect(r.total).toBe(47000);
  });

  it('una parte cancelada o devuelta no se paga', () => {
    for (const status of ['cancelled', 'returned']) {
      const r = storePartPayout({ status, subtotal: 87800, items: [], order: pibox });
      expect(r.total).toBe(0);
      expect(r.products).toBe(87800);
    }
  });
});
