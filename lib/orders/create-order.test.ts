import { describe, expect, it } from 'vitest';
import { inStorePricing, reusableMatchesCredit, toStoreOrderRows } from './create-order';

describe('toStoreOrderRows', () => {
  it('las tiendas las deciden los productos; del navegador solo notas y refrigerado', () => {
    const partes = [
      { storeId: 'a', subtotal: 9000 },
      { storeId: 'b', subtotal: 4000 },
    ];
    const declarado = [
      { store_id: 'a', has_refrigerated: true, notes: 'tocar el timbre', subtotal: 1 },
      // Una tienda que el navegador dice pero que no está en los productos no entra.
      { store_id: 'c', notes: 'no va' },
    ];

    expect(toStoreOrderRows(partes, declarado)).toEqual([
      { store_id: 'a', subtotal: 9000, has_refrigerated: true, notes: 'tocar el timbre' },
      { store_id: 'b', subtotal: 4000, has_refrigerated: false, notes: '' },
    ]);
  });
});

describe('inStorePricing', () => {
  it('en mostrador no hay domicilio ni comisiones: se cobra lo de los productos', () => {
    expect(inStorePricing(18000, 20000)).toEqual({
      productsSubtotal: 18000,
      productsListSubtotal: 20000,
      discountTotal: 2000,
      serviceCommission: 0,
      messagesAmount: 0,
      platformCommission: 0,
      deliveryFee: 0,
      total: 18000,
    });
  });
});

describe('reusableMatchesCredit: el reintento no pierde el saldo apartado', () => {
  it('el pedido ya tiene el saldo apartado y el disponible quedó en 0: se reutiliza', () => {
    // El caso real: el primer intento apartó el saldo, abrir la pasarela falló y
    // el comprador volvió a «Confirmar y pagar». Antes se creaba otro pedido sin
    // saldo y ZonaPagos cobraba el total.
    expect(reusableMatchesCredit(10000, true, 0)).toBe(true);
  });

  it('el pedido tiene saldo pero ahora no lo quiere usar: no sirve', () => {
    expect(reusableMatchesCredit(10000, false, 0)).toBe(false);
  });

  it('el pedido no tiene saldo y ahora quiere usar el que tiene: no sirve', () => {
    expect(reusableMatchesCredit(0, true, 5000)).toBe(false);
  });

  it('el pedido no tiene saldo y quiere usarlo pero no tiene: sirve', () => {
    expect(reusableMatchesCredit(0, true, 0)).toBe(true);
  });

  it('sin saldo de por medio: sirve', () => {
    expect(reusableMatchesCredit(0, false, 0)).toBe(true);
  });
});
