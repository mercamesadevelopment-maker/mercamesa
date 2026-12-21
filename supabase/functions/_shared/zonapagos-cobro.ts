/**
 * Lo que se le cobra a ZonaPagos por un pedido, y el cuerpo de las dos llamadas
 * que lo cobran: `InicioPago` (pasarela) y `PagoAPTC` (tarjeta guardada).
 *
 * El monto sale SIEMPRE del pedido guardado, nunca de lo que mande el navegador:
 * `total - credit_applied`. `credit_applied` es el saldo a favor que la base
 * apartó al crear el pedido (`reserve_order_credit`, `least(saldo, total)`), así
 * que un reintento cobra exactamente lo mismo que el primer intento.
 *
 * Sin dependencias de Deno: lo prueba Vitest (`lib/payments/zonapagos-cobro.test.ts`).
 */
import { valorMinimoDeFraccion } from './zonapagos-fraccion.ts';

export interface PedidoACobrar {
  total: number | string;
  credit_applied?: number | string | null;
}

/** Lo que falta por pagar en la pasarela. 0 o menos: el saldo ya lo cubrió. */
export function montoACobrar(order: PedidoACobrar): number {
  const total = Number(order.total) || 0;
  const saldo = Number(order.credit_applied ?? 0) || 0;
  return Math.round((total - saldo) * 100) / 100;
}

export const PEDIDO_PAGADO_CON_SALDO = 'Este pedido ya quedó pagado con tu saldo a favor.';

/** El monto a cobrar, o lanza si el saldo ya cubrió todo: no se abre un pago de $0. */
export function montoACobrarOFallar(order: PedidoACobrar): number {
  const monto = montoACobrar(order);
  if (!(monto > 0)) throw new Error(PEDIDO_PAGADO_CON_SALDO);
  return monto;
}

/**
 * Lo que se cobra por un cambio de dirección: la diferencia del domicilio,
 * leída del cambio guardado (`order_address_changes.difference`). Sin
 * diferencia a pagar no se abre un pago.
 */
export function montoACobrarCambio(cambio: { difference: number | string; status: string }): number {
  if (cambio.status !== 'pendiente_pago') {
    throw new Error('Este cambio de dirección ya no espera pago. Revisa tu pedido en «Mis órdenes».');
  }
  const monto = Math.round((Number(cambio.difference) || 0) * 100) / 100;
  if (!(monto > 0)) throw new Error('Este cambio de dirección no tiene nada que pagar.');
  return monto;
}

/** Lo que manda el navegador. Su `total` se ignora a propósito. */
export interface CompraDelNavegador {
  orderId: string;
  idPago: string;
  descripcion?: string | null;
  iva?: number | null;
  email?: string;
  idCliente?: string;
  tipoIdCliente?: string;
  nombreCliente?: string;
  apellidoCliente?: string;
  telefonoCliente?: string;
  guardarTarjeta?: boolean;
  /** Si paga la diferencia de un cambio de dirección (`order_address_changes.id`). */
  cambioId?: string | null;
  /** Informativo: no se usa para cobrar. */
  total?: unknown;
}

export interface ConfigZonaPagos {
  idComercio: number;
  usuario: string | undefined;
  clave: string | undefined;
  codigoServicio: string | undefined;
  appUrl: string;
}

/** El cuerpo de `InicioPago`, con el monto del pedido. */
export function armarInicioPago(montoACobrarDelPedido: number, compra: CompraDelNavegador, config: ConfigZonaPagos) {
  // ZonaPagos rechaza una descripción de más de 70 caracteres. El navegador ya
  // la recorta (`lib/payments/payment-description.ts`); esto es la red de abajo.
  const descripcion = String(compra.descripcion ?? '').trim().slice(0, 70) || 'Pedido MercaMesa';

  return {
    InformacionPago: {
      flt_total_con_iva: montoACobrarDelPedido,
      flt_valor_iva: compra.iva || 0,
      str_id_pago: compra.idPago,
      str_descripcion_pago: descripcion,
      str_email: compra.email,
      str_id_cliente: compra.idCliente,
      str_tipo_id: compra.tipoIdCliente,
      str_nombre_cliente: compra.nombreCliente,
      str_apellido_cliente: compra.apellidoCliente,
      str_telefono_cliente: compra.telefonoCliente,
      str_opcional1: compra.orderId || '',
      str_opcional2: '',
      str_opcional3: '',
      str_opcional4: '',
      str_opcional5: '',
    },
    InformacionSeguridad: {
      int_id_comercio: config.idComercio,
      str_usuario: config.usuario,
      str_clave: config.clave,
      int_modalidad: 1,
    },
    AdicionalesPago: [
      { int_codigo: 111, str_valor: '0' },
      { int_codigo: 112, str_valor: '0' },
    ],
    AdicionalesConfiguracion: [
      { int_codigo: 50, str_valor: config.codigoServicio },
      { int_codigo: 100, str_valor: '1' },
      { int_codigo: 101, str_valor: '1' },
      { int_codigo: 102, str_valor: '1' },
      { int_codigo: 103, str_valor: '0' },
      { int_codigo: 104, str_valor: urlDeRegreso(config.appUrl, compra) },
      // Mínimo de cada parte si el pago se divide; no puede pasar de lo que se cobra.
      { int_codigo: 105, str_valor: String(valorMinimoDeFraccion(montoACobrarDelPedido)) },
      { int_codigo: 106, str_valor: '3' },
      { int_codigo: 107, str_valor: '0' },
      { int_codigo: 108, str_valor: '1' },
      { int_codigo: 109, str_valor: '1' },
      { int_codigo: 110, str_valor: '0' },
      ...(compra.guardarTarjeta ? [{ int_codigo: 200, str_valor: '1' }] : []),
    ],
  };
}

/** A dónde vuelve el comprador. Con un cambio de dirección, lleva su id para aplicarlo al volver. */
export function urlDeRegreso(appUrl: string, compra: Pick<CompraDelNavegador, 'orderId' | 'cambioId'>): string {
  const base = `${appUrl}/orders/payment-status?order_id=${compra.orderId}`;
  return compra.cambioId ? `${base}&cambio=${encodeURIComponent(compra.cambioId)}` : base;
}

/** El cuerpo de `PagoAPTC` (tarjeta guardada), con el monto del pedido. */
export function armarPagoConToken(
  montoACobrarDelPedido: number,
  datos: { orderId: string; idPago: string; token: string; clientIp: string },
  config: Pick<ConfigZonaPagos, 'idComercio' | 'usuario' | 'clave'>
) {
  return {
    int_id_comercio: config.idComercio,
    str_usuario: config.usuario,
    str_clave: config.clave,
    str_tipo_identificador: '1',
    str_identificador: datos.token,
    str_id_pago: datos.idPago,
    str_total_con_iva: String(montoACobrarDelPedido),
    str_valor_iva: '0',
    int_no_cuotas: 1,
    str_descripcion_pago: `Pedido ${datos.orderId}`,
    str_direccion_ip_cliente: datos.clientIp,
  };
}
