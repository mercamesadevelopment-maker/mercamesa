import { describe, expect, it } from 'vitest';
import {
  cierreDeVentana,
  diferenciaDeDomicilio,
  domicilioVigente,
  estadoDomiciliario,
  puedeCambiarDireccion,
  reservaACancelar,
  segundosRestantes,
  tiempoRestanteLabel,
  validarVentana,
  type PedidoParaCambio,
} from './address-change-rules';

const PAGADO = '2026-12-18T15:00:00.000Z';
const pedido = (cambios: Partial<PedidoParaCambio> = {}): PedidoParaCambio => ({
  paymentStatus: 'approved',
  paidAt: PAGADO,
  deliveryAddressId: 'dir-1',
  partStatuses: ['confirmed'],
  ...cambios,
});
const a = (segundos: number) => new Date(new Date(PAGADO).getTime() + segundos * 1000);
const reserva = (status_cd: number | null, relaunched: string | null = null) => ({
  booking_id: 'b-1',
  relaunched_to_booking_id: relaunched,
  status_cd,
});

describe('puedeCambiarDireccion', () => {
  it('dentro de la ventana y sin domiciliario, se puede', () => {
    const r = puedeCambiarDireccion({ pedido: pedido(), reserva: null, ventanaMin: 5, ahora: a(60) });
    expect(r).toEqual({ puede: true, segundosRestantes: 240, domiciliario: 'sin_reserva' });
  });

  it('la ventana sale del parámetro', () => {
    expect(puedeCambiarDireccion({ pedido: pedido(), reserva: null, ventanaMin: 5, ahora: a(300) }).puede).toBe(false);
    expect(puedeCambiarDireccion({ pedido: pedido(), reserva: null, ventanaMin: 10, ahora: a(300) }).puede).toBe(true);
  });

  it('pasada la ventana no se puede', () => {
    const r = puedeCambiarDireccion({ pedido: pedido(), reserva: null, ventanaMin: 5, ahora: a(301) });
    expect(r).toMatchObject({ puede: false, motivo: 'ventana_vencida' });
  });

  it('sin pago aprobado no se puede', () => {
    const r = puedeCambiarDireccion({
      pedido: pedido({ paymentStatus: 'pending', paidAt: null }),
      reserva: null,
      ventanaMin: 5,
      ahora: a(10),
    });
    expect(r).toMatchObject({ puede: false, motivo: 'sin_pago' });
  });

  it('una venta de mostrador no tiene dirección', () => {
    const r = puedeCambiarDireccion({ pedido: pedido({ deliveryAddressId: null }), reserva: null, ventanaMin: 5, ahora: a(10) });
    expect(r).toMatchObject({ puede: false, motivo: 'mostrador' });
  });

  it('con una parte en camino, entregada, o todo cancelado, no se puede', () => {
    for (const partStatuses of [['dispatched'], ['delivered'], ['cancelled'], ['packing', 'dispatched']]) {
      const r = puedeCambiarDireccion({ pedido: pedido({ partStatuses }), reserva: null, ventanaMin: 5, ahora: a(10) });
      expect(r).toMatchObject({ puede: false, motivo: 'cerrado' });
    }
  });

  it('una parte cancelada no impide cambiar las demás', () => {
    const r = puedeCambiarDireccion({
      pedido: pedido({ partStatuses: ['cancelled', 'at_collection'] }),
      reserva: null,
      ventanaMin: 5,
      ahora: a(10),
    });
    expect(r.puede).toBe(true);
  });

  it('con Pibox buscando conductor se puede: se cancela y se pide otro', () => {
    const r = puedeCambiarDireccion({ pedido: pedido({ partStatuses: ['at_collection'] }), reserva: reserva(0), ventanaMin: 5, ahora: a(10) });
    expect(r).toMatchObject({ puede: true, domiciliario: 'buscando' });
  });

  it('con un conductor asignado, recogiendo o con el paquete, no se puede', () => {
    for (const status of [1, 5, 6, 7, 4]) {
      const r = puedeCambiarDireccion({ pedido: pedido(), reserva: reserva(status), ventanaMin: 5, ahora: a(10) });
      expect(r).toMatchObject({ puede: false, motivo: 'con_conductor' });
    }
  });

  it('si el conductor canceló y Pibox relanzó, vuelve a buscar: se puede', () => {
    const r = puedeCambiarDireccion({ pedido: pedido(), reserva: reserva(100, 'b-2'), ventanaMin: 5, ahora: a(10) });
    expect(r).toMatchObject({ puede: true, domiciliario: 'buscando' });
  });
});

describe('estadoDomiciliario y reservaACancelar', () => {
  it('una reserva cerrada sin conductor o cancelada es como no tener', () => {
    expect(estadoDomiciliario(reserva(101))).toBe('sin_reserva');
    expect(estadoDomiciliario(reserva(102))).toBe('sin_reserva');
  });

  it('programada cuenta como buscando', () => {
    expect(estadoDomiciliario(reserva(109))).toBe('buscando');
  });

  it('se cancela el id relanzado, si lo hay', () => {
    expect(reservaACancelar(reserva(100, 'b-2'))).toBe('b-2');
    expect(reservaACancelar(reserva(0))).toBe('b-1');
  });
});

describe('diferenciaDeDomicilio', () => {
  it('más caro se cobra, más barato vuelve como saldo', () => {
    expect(diferenciaDeDomicilio(8000, 11500)).toEqual({ tipo: 'cobrar', monto: 3500 });
    expect(diferenciaDeDomicilio(8000, 6200)).toEqual({ tipo: 'devolver', monto: 1800 });
    expect(diferenciaDeDomicilio(8000, 8000)).toEqual({ tipo: 'igual', monto: 0 });
  });

  it('se compara en pesos enteros', () => {
    expect(diferenciaDeDomicilio(8000.4, 8000.2)).toEqual({ tipo: 'igual', monto: 0 });
  });
});

describe('domicilioVigente', () => {
  it('sin cambios aplicados es el del pedido', () => {
    expect(domicilioVigente(8000, [])).toBe(8000);
    expect(domicilioVigente(8000, [{ new_fee: 9000, applied_at: null }])).toBe(8000);
  });

  it('con cambios es el del último aplicado', () => {
    expect(
      domicilioVigente(8000, [
        { new_fee: 9000, applied_at: '2026-12-18T15:01:00Z' },
        { new_fee: 7000, applied_at: '2026-12-18T15:03:00Z' },
      ])
    ).toBe(7000);
  });
});

describe('parámetro y textos', () => {
  it('los minutos van de 1 a 30, enteros', () => {
    expect(validarVentana(5)).toBeNull();
    expect(validarVentana(0)).not.toBeNull();
    expect(validarVentana(31)).not.toBeNull();
    expect(validarVentana(2.5)).not.toBeNull();
    expect(validarVentana('5')).not.toBeNull();
  });

  it('segundosRestantes nunca es negativo', () => {
    expect(segundosRestantes(PAGADO, 5, a(400))).toBe(0);
  });

  it('el tiempo se dice en minutos y, al final, en segundos', () => {
    expect(tiempoRestanteLabel(240)).toBe('quedan 4 min');
    expect(tiempoRestanteLabel(61)).toBe('quedan 2 min');
    expect(tiempoRestanteLabel(35)).toBe('quedan 35 s');
  });
});

describe('cierreDeVentana', () => {
  it('suma los minutos al pago aprobado', () => {
    expect(
      cierreDeVentana({ paidAt: '2026-12-18T15:00:00.000Z', deliveryAddressId: 'd', paymentStatus: 'approved' }, 5)
    ).toBe('2026-12-18T15:05:00.000Z');
  });
  it('sin pago o sin dirección no hay ventana', () => {
    expect(cierreDeVentana({ paidAt: null, deliveryAddressId: 'd', paymentStatus: 'approved' }, 5)).toBeNull();
    expect(cierreDeVentana({ paidAt: '2026-12-18T15:00:00Z', deliveryAddressId: null, paymentStatus: 'approved' }, 5)).toBeNull();
    expect(cierreDeVentana({ paidAt: '2026-12-18T15:00:00Z', deliveryAddressId: 'd', paymentStatus: 'pending' }, 5)).toBeNull();
  });
});
