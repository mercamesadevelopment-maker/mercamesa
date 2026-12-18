import { describe, expect, it } from 'vitest';
import {
  chargeLines,
  moneyFlow,
  orderPayoutState,
  payoutState,
  storeEntitlement,
  type DetailMoney,
  type DetailPart,
  type DetailRefund,
} from './payment-detail-rules';

// MM-2026-001100, con sus números reales: Decorarte canceló su parte y se le
// devolvió al comprador a su saldo; Alikamp sigue en «Empacando».
const pedido: DetailMoney = {
  subtotal: 77500,
  serviceCommission: 2317,
  messages: 720,
  platformCommission: 12081,
  deliveryFee: 13800,
  storeDeliveryInTotal: 0,
  storeDeliveryOutside: 0,
  addressChangeFee: 0,
  discount: 0,
  total: 106418,
  creditApplied: 0,
};
const decorarte: DetailPart = { id: 'decorarte', status: 'cancelled', subtotal: 35500, payouts: [], dispatched: false };
const alikamp: DetailPart = { id: 'alikamp', status: 'packing', subtotal: 42000, payouts: [], dispatched: false };
const devolucion: DetailRefund = {
  storeOrderId: 'decorarte',
  method: 'credit',
  liable: 'platform',
  products: 35500,
  serviceCommission: 1061,
  platformCommission: 5484,
  messages: 0,
  delivery: 0,
  total: 42045,
  charge: null,
};

describe('el detalle de un pago', () => {
  it('las líneas del cobro suman el total', () => {
    expect(chargeLines(pedido).reduce((s, l) => s + l.amount, 0)).toBe(106418);
    expect(chargeLines(pedido).map((l) => l.label)).not.toContain('Domicilio del comercio');
  });

  it('MM-2026-001100: a dónde fue la plata', () => {
    expect(moneyFlow(pedido, [decorarte, alikamp], [devolucion])).toEqual({
      cobrado: 106418,
      pagadoConSaldo: 0,
      pagadoPorPasarela: 106418,
      devueltoASaldo: 42045,
      devueltoEnDinero: 0,
      paraComercios: 42000,
      pagadoAComercios: 0,
      pendienteAComercios: 42000,
      domicilioPibox: 13800,
      sinDestino: 0,
      asumidoPorMercaMesa: 0,
      // Las comisiones y los mensajes que no se devolvieron: (2317-1061) + (12081-5484) + 720.
      paraMercaMesa: 8573,
      cuadra: true,
      diferencia: 0,
      pagado: true,
    });
  });

  it('una parte cancelada no se le paga al comercio; una entregada, sus productos', () => {
    expect(storeEntitlement(decorarte, 0)).toBe(0);
    expect(storeEntitlement({ status: 'delivered', subtotal: 42000 }, 0)).toBe(42000);
  });

  it('el domicilio propio cobrado con el pedido es del comercio', () => {
    const conDomicilio = { ...pedido, deliveryFee: 0, storeDeliveryInTotal: 8000, total: 77500 + 2317 + 720 + 12081 + 8000 };
    const f = moneyFlow(conDomicilio, [{ status: 'delivered', subtotal: 77500, payouts: [], dispatched: true }], []);
    expect(f.paraComercios).toBe(85500);
    expect(f.domicilioPibox).toBe(0);
    expect(f.cuadra).toBe(true);
  });

  it('una devolución que asume el comercio se le descuenta a él', () => {
    const asumida: DetailRefund = {
      ...devolucion,
      method: 'money',
      liable: 'store',
      products: 10000,
      serviceCommission: 299,
      platformCommission: 1560,
      total: 11859,
      charge: { amount: 10000, voided: false, payouts: [{ consecutive: 3, status: 'approved', paidAt: '2026-12-01' }] },
    };
    const entregada: DetailPart = {
      id: 'decorarte',
      status: 'delivered',
      subtotal: 77500,
      payouts: [{ consecutive: 3, status: 'approved', paidAt: '2026-12-01' }],
      dispatched: true,
    };
    const f = moneyFlow(pedido, [entregada], [asumida]);
    expect(f.devueltoEnDinero).toBe(11859);
    expect(f.paraComercios).toBe(67500);
    expect(f.pagadoAComercios).toBe(67500);
    expect(f.cuadra).toBe(true);
  });

  it('pagado en parte con saldo: saldo más pasarela es el total', () => {
    const f = moneyFlow({ ...pedido, creditApplied: 42045 }, [alikamp], []);
    expect(f.pagadoConSaldo + f.pagadoPorPasarela).toBe(106418);
  });

  it('un pedido que no se pagó no reparte nada, aunque tenga total (MM-2026-001106)', () => {
    const f = moneyFlow({ ...pedido, creditApplied: 42045 }, [{ ...alikamp, status: 'cancelled' }], [], { paid: false });
    expect(f).toMatchObject({ cobrado: 0, pagadoConSaldo: 0, pagadoPorPasarela: 0, domicilioPibox: 0, sinDestino: 0, paraMercaMesa: 0, cuadra: true });
  });

  it('MM-2026-001019: pagado, cancelado y sin devolución: la plata queda sin destino', () => {
    const m: DetailMoney = { ...pedido, subtotal: 33000, serviceCommission: 987, messages: 720, platformCommission: 5206, deliveryFee: 10200, total: 50113 };
    const f = moneyFlow(m, [{ status: 'cancelled', subtotal: 33000, payouts: [], dispatched: false }], []);
    expect(f).toMatchObject({ sinDestino: 43200, domicilioPibox: 0, paraComercios: 0, asumidoPorMercaMesa: 0, paraMercaMesa: 6913, cuadra: true });
  });

  it('MM-2026-001091: entregado y devuelto completo, lo asume logística: MercaMesa pone la diferencia', () => {
    const m: DetailMoney = { ...pedido, subtotal: 79000, serviceCommission: 2362, messages: 720, platformCommission: 12312, deliveryFee: 16800, total: 111194 };
    const completa: DetailRefund = {
      ...devolucion,
      storeOrderId: 'kelly',
      liable: 'logistics',
      products: 79000,
      serviceCommission: 2362,
      platformCommission: 12312,
      messages: 720,
      delivery: 16800,
      total: 111194,
    };
    const f = moneyFlow(m, [{ id: 'kelly', status: 'delivered', subtotal: 79000, payouts: [], dispatched: true }], [completa]);
    expect(f).toMatchObject({ devueltoASaldo: 111194, paraComercios: 79000, domicilioPibox: 16800, sinDestino: 0, asumidoPorMercaMesa: 95800, paraMercaMesa: -95800, cuadra: true });
  });

  it('el estado del pago al comercio sale de su dispersión', () => {
    expect(payoutState([])).toBe('sin_liquidar');
    expect(payoutState([{ consecutive: 1, status: 'draft', paidAt: null }])).toBe('en_borrador');
    expect(payoutState([{ consecutive: 1, status: 'approved', paidAt: null }])).toBe('en_proceso');
    expect(payoutState([{ consecutive: 1, status: 'approved', paidAt: '2026-12-12' }])).toBe('pagada');
    expect(payoutState([{ consecutive: 1, status: 'cancelled', paidAt: null }])).toBe('sin_liquidar');
  });
});

describe('orderPayoutState', () => {
  const pagada = { consecutive: 7, status: 'approved', paidAt: '2026-12-01T00:00:00Z' };
  const aprobada = { consecutive: 8, status: 'approved', paidAt: null };
  const borrador = { consecutive: null, status: 'draft', paidAt: null };
  const cancelada = { consecutive: 6, status: 'cancelled', paidAt: null };
  const ok = { paymentApproved: true };

  it('todas las partes vivas pagadas', () => {
    expect(orderPayoutState([{ status: 'delivered', payouts: [pagada] }], ok)).toBe('pagado');
  });

  it('una pagada y otra no es parcial', () => {
    expect(
      orderPayoutState([{ status: 'delivered', payouts: [pagada] }, { status: 'delivered', payouts: [] }], ok)
    ).toBe('parcial');
  });

  it('la parte cancelada no cuenta (MM-2026-001100: Decorarte cancelada, Alikamp sin liquidar)', () => {
    expect(
      orderPayoutState([{ status: 'cancelled', payouts: [] }, { status: 'packing', payouts: [] }], ok)
    ).toBe('pendiente');
    expect(
      orderPayoutState([{ status: 'cancelled', payouts: [] }, { status: 'delivered', payouts: [pagada] }], ok)
    ).toBe('pagado');
  });

  it('en una dispersión aprobada sin marcar, o en borrador, está en proceso', () => {
    expect(orderPayoutState([{ status: 'delivered', payouts: [aprobada] }], ok)).toBe('en_proceso');
    expect(orderPayoutState([{ status: 'delivered', payouts: [borrador] }], ok)).toBe('en_proceso');
  });

  it('una dispersión cancelada no cuenta: vuelve a estar por dispersar', () => {
    expect(orderPayoutState([{ status: 'delivered', payouts: [cancelada] }], ok)).toBe('pendiente');
  });

  it('sin pago aprobado o con todo cerrado no aplica', () => {
    expect(orderPayoutState([{ status: 'delivered', payouts: [] }], { paymentApproved: false })).toBe('no_aplica');
    expect(orderPayoutState([{ status: 'returned', payouts: [] }], ok)).toBe('no_aplica');
    expect(orderPayoutState([], ok)).toBe('no_aplica');
  });
});

describe('cambio de dirección', () => {
  const vivo: DetailPart = { id: 'alikamp', status: 'packing', subtotal: 77500, payouts: [], dispatched: false };
  const sinCancelar = { ...pedido };
  const devolucionCambio = (monto: number): DetailRefund => ({
    storeOrderId: null,
    origin: 'address_change',
    method: 'credit',
    liable: 'platform',
    products: 0,
    serviceCommission: 0,
    platformCommission: 0,
    messages: 0,
    delivery: monto,
    total: monto,
    charge: null,
  });

  it('más caro: lo pagado aparte se cobra y va a Pibox, y cuadra', () => {
    const f = moneyFlow({ ...sinCancelar, addressChangeFee: 4500 }, [vivo], []);
    expect(f.cobrado).toBe(106418 + 4500);
    expect(f.domicilioPibox).toBe(13800 + 4500);
    expect(f.asumidoPorMercaMesa).toBe(0);
    expect(f.cuadra).toBe(true);
  });

  it('más barato: lo que sobró vuelve como saldo y Pibox cobra el nuevo, sin que lo asuma MercaMesa', () => {
    const f = moneyFlow(sinCancelar, [vivo], [devolucionCambio(3000)]);
    expect(f.devueltoASaldo).toBe(3000);
    expect(f.domicilioPibox).toBe(10800);
    expect(f.asumidoPorMercaMesa).toBe(0);
    expect(f.cuadra).toBe(true);
  });

  it('pagado pero no aplicado: lo pagado vuelve como saldo y el domicilio sigue igual', () => {
    const f = moneyFlow({ ...sinCancelar, addressChangeFee: 4500 }, [vivo], [devolucionCambio(4500)]);
    expect(f.domicilioPibox).toBe(13800);
    expect(f.devueltoASaldo).toBe(4500);
    expect(f.cuadra).toBe(true);
  });
});
