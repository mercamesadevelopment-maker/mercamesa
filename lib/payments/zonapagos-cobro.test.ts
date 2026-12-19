import { describe, expect, it } from 'vitest';
import {
  PEDIDO_PAGADO_CON_SALDO,
  armarInicioPago,
  armarPagoConToken,
  montoACobrar,
  montoACobrarCambio,
  montoACobrarOFallar,
  urlDeRegreso,
} from '../../supabase/functions/_shared/zonapagos-cobro';

const CONFIG = { idComercio: 1, usuario: 'u', clave: 'c', codigoServicio: 's', appUrl: 'https://ejemplo.test' };
const COMPRA = { orderId: 'pedido-1', idPago: '123', descripcion: 'Pedido MM-2026-000010', total: 0 };

const parametro = (payload: ReturnType<typeof armarInicioPago>, codigo: number) =>
  payload.AdicionalesConfiguracion.find((p) => p.int_codigo === codigo)?.str_valor;

describe('el monto que le llega a ZonaPagos', () => {
  it('sin saldo a favor: el total del pedido', () => {
    const monto = montoACobrarOFallar({ total: 80000, credit_applied: 0 });
    const payload = armarInicioPago(monto, COMPRA, CONFIG);
    expect(payload.InformacionPago.flt_total_con_iva).toBe(80000);
    expect(parametro(payload, 105)).toBe('10000');
  });

  it('con saldo parcial: el total menos el saldo apartado', () => {
    const monto = montoACobrarOFallar({ total: '51229', credit_applied: '42045' });
    const payload = armarInicioPago(monto, COMPRA, CONFIG);
    expect(payload.InformacionPago.flt_total_con_iva).toBe(9184);
    // El 105 nunca pasa de lo que se cobra: ZonaPagos rechazaba el pago entero.
    expect(parametro(payload, 105)).toBe('9184');
  });

  it('credit_applied null cuenta como 0', () => {
    expect(montoACobrar({ total: 45000, credit_applied: null })).toBe(45000);
  });

  it('con decimales no arrastra errores de coma flotante', () => {
    expect(montoACobrar({ total: 12500.5, credit_applied: 2000.2 })).toBe(10500.3);
  });

  it('si el saldo cubrió todo, no se abre un pago de $0', () => {
    expect(() => montoACobrarOFallar({ total: 30000, credit_applied: 30000 })).toThrow(PEDIDO_PAGADO_CON_SALDO);
  });

  it('el total que manda el navegador se ignora', () => {
    const payload = armarInicioPago(
      montoACobrarOFallar({ total: 70000, credit_applied: 5000 }),
      { ...COMPRA, total: 1 },
      CONFIG
    );
    expect(payload.InformacionPago.flt_total_con_iva).toBe(65000);
  });

  it('la tarjeta guardada cobra el mismo monto', () => {
    const monto = montoACobrarOFallar({ total: 51229, credit_applied: 42045 });
    const pago = armarPagoConToken(monto, { orderId: 'pedido-1', idPago: '1', token: 't', clientIp: '0.0.0.0' }, CONFIG);
    expect(pago.str_total_con_iva).toBe('9184');
  });

  it('la descripción no pasa de 70 caracteres y guardar tarjeta agrega el 200', () => {
    const payload = armarInicioPago(10000, { ...COMPRA, descripcion: 'x'.repeat(100), guardarTarjeta: true }, CONFIG);
    expect(payload.InformacionPago.str_descripcion_pago).toHaveLength(70);
    expect(parametro(payload, 200)).toBe('1');
  });
});

describe('la diferencia de un cambio de dirección', () => {
  it('cobra la diferencia guardada en el cambio', () => {
    expect(montoACobrarCambio({ difference: '4500.00', status: 'pendiente_pago' })).toBe(4500);
  });

  it('no abre un pago sin diferencia o con el cambio ya pagado', () => {
    expect(() => montoACobrarCambio({ difference: 0, status: 'pendiente_pago' })).toThrow();
    expect(() => montoACobrarCambio({ difference: -3000, status: 'pendiente_pago' })).toThrow();
    expect(() => montoACobrarCambio({ difference: 4500, status: 'por_aplicar' })).toThrow();
  });

  it('el regreso de la pasarela lleva el id del cambio', () => {
    expect(urlDeRegreso('https://ejemplo.test', { orderId: 'p1', cambioId: 'c1' })).toBe(
      'https://ejemplo.test/orders/payment-status?order_id=p1&cambio=c1'
    );
    expect(urlDeRegreso('https://ejemplo.test', { orderId: 'p1' })).toBe(
      'https://ejemplo.test/orders/payment-status?order_id=p1'
    );
    const payload = armarInicioPago(4500, { ...COMPRA, cambioId: 'c1' }, CONFIG);
    expect(parametro(payload, 104)).toContain('&cambio=c1');
  });
});
