import { describe, expect, it } from 'vitest';
import { deliveryEtaText, deliveryStage, toDeliveryView } from './delivery-view';
import type { PiboxBookingRow } from './types';

const fila = (over: Partial<PiboxBookingRow> = {}): PiboxBookingRow =>
  ({
    booking_id: 'b-1',
    status_cd: 1,
    package_status_cd: 0,
    driver_name: 'Ana',
    driver_phone: '+573001234567',
    vehicle_plates: 'ABC12D',
    tracking_link: 'https://pibox.app/tracking/x',
    updated_at: '2026-10-13T12:00:00Z',
    is_active: true,
    final_cost: null,
    estimated_cost: 9000,
    pickup_validation_code: 'RECOGE',
    validation_code: 'ENTREGA',
    relaunched_to_booking_id: 'b-2',
    raw: { secreto: true },
    estimated_trip_minutes: null,
    picked_up_at: null,
    ...over,
  }) as PiboxBookingRow;

describe('deliveryStage', () => {
  it.each([
    [0, 'searching'],
    [1, 'assigned'],
    [5, 'picking_up'],
    [6, 'on_the_way'],
    [7, 'on_the_way'],
    [4, 'delivered'],
    [109, 'scheduled'],
    // Canceló el conductor: Picap ya está buscando otro sobre la misma reserva.
    [100, 'searching'],
    [101, 'closed'],
    [102, 'closed'],
  ])('estado %i → %s', (status_cd, etapa) => {
    expect(deliveryStage({ status_cd, package_status_cd: 0 })).toBe(etapa);
  });

  it('el paquete entregado cuenta como entregado aunque la reserva no haya cerrado', () => {
    expect(deliveryStage({ status_cd: 7, package_status_cd: 2 })).toBe('delivered');
  });
});

describe('toDeliveryView: lo que ve cada rol', () => {
  it('el comprador no ve costo ni código de recogida', () => {
    const v = toDeliveryView(fila(), 'buyer');
    expect(v.cost).toBeUndefined();
    expect(v.pickupValidationCode).toBeUndefined();
    expect(v.deliveryValidationCode).toBe('ENTREGA');
    expect(v.relaunchedTo).toBeUndefined();
  });

  it('la tienda no ve el código de entrega', () => {
    const v = toDeliveryView(fila(), 'store');
    expect(v.cost).toBe(9000);
    expect(v.pickupValidationCode).toBe('RECOGE');
    expect(v.deliveryValidationCode).toBeUndefined();
  });

  it('el admin ve todo, menos el raw', () => {
    const v = toDeliveryView(fila({ final_cost: 8500 }), 'admin');
    expect(v.cost).toBe(8500);
    expect(v.relaunchedTo).toBe('b-2');
    expect(JSON.stringify(v)).not.toContain('secreto');
  });

  it('sin datos del conductor, driver es null', () => {
    const v = toDeliveryView(fila({ driver_name: null, driver_phone: null, vehicle_plates: null }), 'buyer');
    expect(v.driver).toBeNull();
  });
});

describe('toDeliveryView: tiempo estimado', () => {
  it.each(['buyer', 'store', 'admin'] as const)('%s ve el recorrido y, sin recogida, no hay hora de llegada', (viewer) => {
    const v = toDeliveryView(fila({ estimated_trip_minutes: 15 }), viewer);
    expect(v.etaMinutes).toBe(15);
    expect(v.etaArrival).toBeNull();
  });

  it('con la recogida, la hora de llegada es recogida + recorrido', () => {
    const v = toDeliveryView(fila({ status_cd: 6, estimated_trip_minutes: 15, picked_up_at: '2026-12-17T20:25:00Z' }), 'buyer');
    expect(v.etaArrival).toBe('2026-12-17T20:40:00.000Z');
  });

  it('una reserva de antes, sin tiempo, no muestra nada', () => {
    const v = toDeliveryView(fila({ picked_up_at: '2026-12-17T20:25:00Z' }), 'buyer');
    expect(v.etaMinutes).toBeNull();
    expect(v.etaArrival).toBeNull();
  });
});

describe('deliveryEtaText', () => {
  it('antes de recoger dice el recorrido', () => {
    expect(deliveryEtaText({ stage: 'assigned', etaMinutes: 15, etaArrival: null })).toBe(
      'Recorrido estimado: unos 15 min desde que sale del comercio'
    );
  });

  it('en camino dice la hora de llegada', () => {
    expect(
      deliveryEtaText({ stage: 'on_the_way', etaMinutes: 15, etaArrival: '2026-12-17T20:40:00.000Z' })?.replace(/\s/g, ' ')
    ).toMatch(/^Llega hacia las 3:40 p\.?\s?m\.? \(aprox\.\)$/);
  });

  it('entregado, cerrado o sin tiempo: nada', () => {
    expect(deliveryEtaText({ stage: 'delivered', etaMinutes: 15, etaArrival: null })).toBeNull();
    expect(deliveryEtaText({ stage: 'closed', etaMinutes: 15, etaArrival: null })).toBeNull();
    expect(deliveryEtaText({ stage: 'searching', etaMinutes: null, etaArrival: null })).toBeNull();
  });
});
