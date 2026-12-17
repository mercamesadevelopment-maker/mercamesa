import { describe, expect, it } from 'vitest';
import {
  bookingEventTime,
  isForwardPackageStatus,
  buildBookingStatusNote,
  isForwardOrderStatus,
  piboxBookingIsClosed,
  piboxBookingStatusToOrderStatus,
  piboxPackageStatusToOrderStatus,
} from './status-map';

describe('piboxBookingStatusToOrderStatus', () => {
  it('a bordo y entregando pasan el pedido a despachado; finalizado, a entregado', () => {
    expect(piboxBookingStatusToOrderStatus(6)).toBe('dispatched');
    expect(piboxBookingStatusToOrderStatus(7)).toBe('dispatched');
    expect(piboxBookingStatusToOrderStatus(4)).toBe('delivered');
  });

  it('cancelar el mensajero NO cancela la compra', () => {
    // 102 llegó a cancelar pedidos ya pagados; 100 y 101 tampoco tocan el pedido.
    for (const s of [0, 1, 5, 100, 101, 102, 109]) {
      expect(piboxBookingStatusToOrderStatus(s)).toBeNull();
    }
  });
});

describe('piboxPackageStatusToOrderStatus', () => {
  it('mapea recogido, entregado, no recibido y devuelto', () => {
    expect(piboxPackageStatusToOrderStatus(1)).toBe('dispatched');
    expect(piboxPackageStatusToOrderStatus(2)).toBe('delivered');
    expect(piboxPackageStatusToOrderStatus(4)).toBe('returned');
    expect(piboxPackageStatusToOrderStatus(5)).toBe('returned');
    expect(piboxPackageStatusToOrderStatus(3)).toBeNull();
  });
});

describe('piboxBookingIsClosed', () => {
  it('solo sin conductor (101) y cancelada por nosotros (102)', () => {
    expect(piboxBookingIsClosed(101)).toBe(true);
    expect(piboxBookingIsClosed(102)).toBe(true);
    // 100: Pibox relanza solo.
    expect(piboxBookingIsClosed(100)).toBe(false);
    expect(piboxBookingIsClosed(null)).toBe(false);
  });
});

describe('isForwardOrderStatus', () => {
  it('solo deja avanzar', () => {
    expect(isForwardOrderStatus('at_collection', 'dispatched')).toBe(true);
    expect(isForwardOrderStatus('dispatched', 'delivered')).toBe(true);
    // Un evento atrasado no devuelve un pedido entregado.
    expect(isForwardOrderStatus('delivered', 'dispatched')).toBe(false);
    expect(isForwardOrderStatus('dispatched', 'dispatched')).toBe(false);
  });

  it('no pisa estados fuera del recorrido de Pibox', () => {
    expect(isForwardOrderStatus('cancelled' as never, 'delivered')).toBe(false);
  });
});

describe('buildBookingStatusNote', () => {
  it('incluye el conductor y la placa cuando vienen', () => {
    const nota = buildBookingStatusNote(1, { driverName: 'Ana', vehiclePlates: 'ABC12D' });
    expect(nota).toContain('Conductor: Ana (ABC12D)');
  });

  it('nombra un estado desconocido por su número', () => {
    expect(buildBookingStatusNote(999)).toBe('Pibox: estado 999');
  });
});

describe('el orden de los avisos de Picap', () => {
  it('la hora de un aviso de la reserva es `event_created_at`, no la de la reserva', () => {
    expect(bookingEventTime({ created_at: '2026-12-17T13:32:00.032Z', event_created_at: '2026-12-17T09:41:02.173-05:00' })).toBe(
      '2026-12-17T09:41:02.173-05:00'
    );
    // Sin `event_created_at` (un aviso viejo o del simulador), la de siempre.
    expect(bookingEventTime({ created_at: '2026-12-17T13:32:00.032Z' })).toBe('2026-12-17T13:32:00.032Z');
  });

  it('MM-2026-001111: después del aviso del paquete, «Entregando» no cuenta como atrasado', () => {
    // Con la forma real: todos los avisos de la reserva traen el `created_at` de la reserva y el del paquete, el de
    // su creación, 50 ms después. Comparar `created_at` dejaba a «Entregando» antes del paquete y se descartaba.
    const paquete = { created_at: '2026-12-17T13:32:00.082Z' };
    const entregando = { created_at: '2026-12-17T13:32:00.032Z', event_created_at: '2026-12-17T14:41:02.173Z' };
    expect(new Date(bookingEventTime(entregando)!) > new Date(paquete.created_at)).toBe(true);
  });

  it('el estado del paquete solo avanza', () => {
    expect(isForwardPackageStatus(null, 0)).toBe(true);
    expect(isForwardPackageStatus(0, 1)).toBe(true);
    expect(isForwardPackageStatus(1, 2)).toBe(true);
    expect(isForwardPackageStatus(1, 6)).toBe(true);
    expect(isForwardPackageStatus(6, 2)).toBe(true);
    expect(isForwardPackageStatus(1, 4)).toBe(true);
    // Un «recogido» que llega tarde no deshace un «entregado».
    expect(isForwardPackageStatus(2, 1)).toBe(false);
    expect(isForwardPackageStatus(1, 1)).toBe(false);
    expect(isForwardPackageStatus(1, 99)).toBe(false);
  });
});
