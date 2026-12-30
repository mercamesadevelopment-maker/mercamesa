import { describe, expect, it } from 'vitest';
import {
  buyerCancelNotice,
  buyerCancelOptions,
  canCancelPaidPart,
  canCancelUnpaid,
  canCancelWholeOrder,
  canEditUnpaid,
  cancelHistoryNote,
  cancelRefundOrigin,
  storeCancelNotice,
  type CancelableOrder,
  cancelQuantityError,
  cancelsWholePart,
  isCancelablePartStatus,
  planBuyerCancel,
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

const parte = (status: string, leftStore = false) => ({ status, leftStore });
const pedido = (paymentStatus: string, ...parts: ReturnType<typeof parte>[]): CancelableOrder => ({
  paymentStatus,
  bayReady: false,
  parts,
});

describe('cancelar un pedido sin pagar', () => {
  it('se puede mientras todas las partes sigan pendientes', () => {
    expect(canCancelUnpaid(pedido('pending', parte('pending'), parte('pending')))).toBe(true);
    expect(canCancelUnpaid(pedido('rejected', parte('pending')))).toBe(true);
  });

  it('no, si ya se pagó, si una parte avanzó o si ya estaba cancelado', () => {
    expect(canCancelUnpaid(pedido('approved', parte('pending')))).toBe(false);
    expect(canCancelUnpaid(pedido('pending', parte('pending'), parte('packing')))).toBe(false);
    expect(canCancelUnpaid(pedido('pending', parte('cancelled')))).toBe(false);
  });
});

describe('cancelar una parte pagada', () => {
  const pagado = pedido('approved', parte('paid'));

  it('el comprador, solo antes de empacar', () => {
    expect(canCancelPaidPart(pagado, parte('confirmed'), 'buyer')).toBe(true);
    expect(canCancelPaidPart(pagado, parte('paid'), 'buyer')).toBe(true);
    expect(canCancelPaidPart(pagado, parte('packing'), 'buyer')).toBe(false);
    expect(canCancelPaidPart(pagado, parte('at_collection'), 'buyer')).toBe(false);
  });

  it('el comercio y MercaMesa, hasta «Listo Recogida»', () => {
    expect(canCancelPaidPart(pagado, parte('packing'), 'admin')).toBe(true);
    expect(canCancelPaidPart(pagado, parte('at_collection'), 'store')).toBe(true);
    expect(canCancelPaidPart(pagado, parte('dispatched'), 'admin')).toBe(false);
  });

  it('nadie, si ya salió del comercio o de la bahía', () => {
    expect(canCancelPaidPart(pagado, parte('paid', true), 'buyer')).toBe(false);
    expect(canCancelPaidPart({ ...pagado, bayReady: true }, parte('paid'), 'admin')).toBe(false);
  });

  it('el pedido entero, solo si cada parte en pie se puede', () => {
    expect(canCancelWholeOrder(pedido('approved', parte('paid'), parte('cancelled')), 'buyer')).toBe(true);
    expect(canCancelWholeOrder(pedido('approved', parte('paid'), parte('packing')), 'buyer')).toBe(false);
    expect(canCancelWholeOrder(pedido('approved', parte('paid'), parte('packing')), 'admin')).toBe(true);
  });
});

describe('el comprador cancela por el chat (cancelar_pedido)', () => {
  it('sin pagar: el pedido entero, aunque nombre una parte', () => {
    const sinPagar = pedido('pending', parte('pending'), parte('pending'));
    expect(planBuyerCancel(sinPagar, null)).toEqual({ ok: true, scope: 'order', paid: false });
    expect(planBuyerCancel(sinPagar, parte('pending'))).toEqual({ ok: true, scope: 'order', paid: false });
  });

  it('pagado de varios: la parte que nombró, o todo si nombró el pedido', () => {
    const pagado = pedido('approved', parte('paid'), parte('confirmed'));
    expect(planBuyerCancel(pagado, parte('paid'))).toEqual({ ok: true, scope: 'part', paid: true });
    expect(planBuyerCancel(pagado, null)).toEqual({ ok: true, scope: 'order', paid: true });
  });

  it('pagado con una sola parte en pie: la parte es el pedido', () => {
    expect(planBuyerCancel(pedido('approved', parte('paid'), parte('cancelled')), parte('paid'))).toEqual({
      ok: true,
      scope: 'order',
      paid: true,
    });
  });

  it('desde «Empacando» en adelante, o fuera del comercio, no deja', () => {
    for (const estado of ['packing', 'at_collection', 'dispatched', 'in_transit', 'delivered']) {
      expect(planBuyerCancel(pedido('approved', parte(estado)), null)).toMatchObject({ ok: false, reason: 'en_preparacion' });
      expect(planBuyerCancel(pedido('approved', parte(estado), parte('paid')), parte(estado))).toMatchObject({
        ok: false,
        reason: 'en_preparacion',
      });
    }
    expect(planBuyerCancel(pedido('approved', parte('paid', true)), null)).toMatchObject({ ok: false });
    expect(planBuyerCancel(pedido('pending', parte('packing')), null)).toMatchObject({ ok: false, reason: 'en_preparacion' });
  });

  it('el pedido entero no, si un comercio ya empaca: dice que se cancela lo de los otros', () => {
    const r = planBuyerCancel(pedido('approved', parte('paid'), parte('packing')), null);
    expect(r).toMatchObject({ ok: false, reason: 'en_preparacion' });
    expect('message' in r && r.message).toMatch(/código de su parte/);
  });

  it('lo ya cancelado responde como tal', () => {
    expect(planBuyerCancel(pedido('pending', parte('cancelled')), null)).toMatchObject({ ok: false, reason: 'ya_cancelado' });
    expect(planBuyerCancel(pedido('approved', parte('paid'), parte('cancelled')), parte('cancelled'))).toMatchObject({
      ok: false,
      reason: 'ya_cancelado',
    });
  });
});

describe('lo que ofrece la tarjeta del comprador', () => {
  // El botón «Cancelar» de «Mis órdenes» salía en los pedidos sin pagar y no
  // hacía nada. Ahora sale solo con alguna de estas opciones, y siempre con acción.
  it('sin pagar: el pedido entero, nunca una parte', () => {
    expect(buyerCancelOptions(pedido('pending', parte('pending'), parte('pending')), parte('pending'))).toEqual({
      part: false,
      whole: true,
    });
  });

  it('pagado de un solo comercio: el pedido', () => {
    expect(buyerCancelOptions(pedido('approved', parte('paid')), parte('paid'))).toEqual({ part: false, whole: true });
  });

  it('pagado de varios: lo de este comercio o todo, mientras se pueda', () => {
    expect(buyerCancelOptions(pedido('approved', parte('paid'), parte('confirmed')), parte('paid'))).toEqual({
      part: true,
      whole: true,
    });
    // Otro comercio ya empezó a empacar: solo lo de este.
    expect(buyerCancelOptions(pedido('approved', parte('paid'), parte('packing')), parte('paid'))).toEqual({
      part: true,
      whole: false,
    });
    // Este ya empezó: nada desde su tarjeta.
    expect(buyerCancelOptions(pedido('approved', parte('packing'), parte('paid')), parte('packing'))).toEqual({
      part: false,
      whole: false,
    });
  });

  it('entregado o cancelado: nada', () => {
    expect(buyerCancelOptions(pedido('approved', parte('delivered')), parte('delivered'))).toEqual({
      part: false,
      whole: false,
    });
  });
});

describe('quién canceló', () => {
  it('el origen de la devolución', () => {
    expect(cancelRefundOrigin('buyer')).toBe('buyer_cancel');
    expect(cancelRefundOrigin('admin')).toBe('store_cancel');
    expect(cancelRefundOrigin('store')).toBe('store_cancel');
  });

  it('la nota del historial', () => {
    expect(cancelHistoryNote('buyer', '')).toBe('El comprador canceló.');
    expect(cancelHistoryNote('buyer', 'Me equivoqué')).toBe('El comprador canceló: Me equivoqué');
    expect(cancelHistoryNote('admin', 'Lo pidió por WhatsApp')).toBe('MercaMesa canceló: Lo pidió por WhatsApp');
    expect(cancelHistoryNote('store', 'Sin tomate')).toBe('El comercio no pudo cumplir su parte: Sin tomate');
  });

  const aviso = { storeName: 'Arepa Paisa', orderCode: 'MM-2026-001113', reason: 'Me equivoqué.', amount: '$17.500' };

  it('al comprador que cancela se le confirma el saldo, no se le culpa al comercio', () => {
    const n = buyerCancelNotice({ ...aviso, by: 'buyer', wholeOrder: false });
    expect(n.title).toBe('Cancelaste lo de Arepa Paisa');
    expect(n.message).toMatch(/\$17\.500 como saldo a favor/);
    expect(n.message).not.toMatch(/no pudo cumplir/);
  });

  it('el comercio se entera si cancela el comprador o MercaMesa, no si canceló él', () => {
    expect(storeCancelNotice({ ...aviso, by: 'buyer', wholeOrder: true })?.title).toBe('El comprador canceló su pedido');
    expect(storeCancelNotice({ ...aviso, by: 'admin', wholeOrder: true })?.message).toMatch(/^MercaMesa canceló/);
    expect(storeCancelNotice({ ...aviso, by: 'store', wholeOrder: true })).toBeNull();
  });

  it('cuando cancela el comercio, el texto de siempre', () => {
    expect(buyerCancelNotice({ ...aviso, by: 'store', wholeOrder: true }).message).toBe(
      'Arepa Paisa no pudo cumplir el pedido MM-2026-001113: Me equivoqué. Te abonamos $17.500 como saldo a favor.'
    );
  });
});

describe('canEditUnpaid: «Modificar pedido» de un pedido sin pagar', () => {
  // Diana no podía cambiar un pedido sin pagar: solo pagarlo o cancelarlo todo.
  it('sin ningún intento de pago, o con uno ya rechazado: sí', () => {
    expect(canEditUnpaid(pedido('pending', parte('pending'), parte('pending')), false)).toBe(true);
    expect(canEditUnpaid(pedido('rejected', parte('pending')), false)).toBe(true);
  });

  it('con un pago abierto en la pasarela: no, hasta que se resuelva', () => {
    expect(canEditUnpaid(pedido('pending', parte('pending')), true)).toBe(false);
  });

  it('pagado: no', () => {
    expect(canEditUnpaid(pedido('approved', parte('paid')), false)).toBe(false);
  });

  it('cancelado, vencido o con una parte que ya avanzó: no', () => {
    expect(canEditUnpaid(pedido('pending', parte('cancelled')), false)).toBe(false);
    expect(canEditUnpaid(pedido('pending', parte('pending'), parte('packing')), false)).toBe(false);
  });
});
