/**
 * El detalle de un pago en Contabilidad → Pagos: el desglose de lo que se cobró,
 * lo que le toca a cada comercio y a dónde fue la plata. Puro, sin base: lo lee
 * `payment-detail.ts`.
 */

export interface DetailMoney {
  subtotal: number;
  serviceCommission: number;
  messages: number;
  platformCommission: number;
  /** El domicilio de Pibox. */
  deliveryFee: number;
  /** El domicilio del comercio cobrado con el pedido (`store_delivery_collection = 'mercamesa'`). */
  storeDeliveryInTotal: number;
  /** El domicilio del comercio que el comprador paga al recibir: no entra al total. */
  storeDeliveryOutside: number;
  /**
   * Lo cobrado aparte, después del pago, por cambios de dirección que costaban
   * más (`lib/orders/address-change.ts`). No está en `total`.
   */
  addressChangeFee: number;
  /** Informativo: `subtotal` ya viene con el descuento de las ofertas. */
  discount: number;
  total: number;
  creditApplied: number;
}

export interface PayoutLink {
  consecutive: number | null;
  status: string;
  paidAt: string | null;
}

export type PayoutState = 'pagada' | 'en_proceso' | 'en_borrador' | 'sin_liquidar';

export interface DetailRefund {
  storeOrderId: string | null;
  /** `address_change`: lo que sobró del domicilio al cambiar la dirección (o lo pagado de un cambio que no se aplicó). */
  origin?: string;
  /** `credit`: al saldo a favor; lo demás, en dinero. */
  method: string;
  liable: string;
  products: number;
  serviceCommission: number;
  platformCommission: number;
  messages: number;
  delivery: number;
  total: number;
  /** El descuento al comercio cuando él asume la devolución. */
  charge: { amount: number; voided: boolean; payouts: PayoutLink[] } | null;
}

export interface DetailPart {
  /** Para cruzar las devoluciones de la parte. */
  id?: string;
  status: string;
  subtotal: number;
  payouts: PayoutLink[];
  /** Alguna vez salió con el mensajero (`dispatched` o `delivered` en su historial). */
  dispatched?: boolean;
}

/** Las líneas del cobro, en el orden de la factura. Las de cero no se muestran. */
export function chargeLines(m: DetailMoney): { label: string; amount: number }[] {
  return [
    { label: 'Productos de los comercios', amount: m.subtotal },
    { label: 'Comisión de servicio', amount: m.serviceCommission },
    { label: 'Mensajes', amount: m.messages },
    { label: 'Comisión de plataforma', amount: m.platformCommission },
    { label: 'Domicilio (Pibox)', amount: m.deliveryFee },
    { label: 'Domicilio del comercio', amount: m.storeDeliveryInTotal },
    { label: 'Cambio de dirección (pagado aparte)', amount: m.addressChangeFee },
  ].filter((l) => l.amount !== 0);
}

/** En qué va la parte de un comercio respecto a su pago: la línea de la dispersión que la incluye. */
export function payoutState(links: PayoutLink[]): PayoutState {
  const vivas = links.filter((l) => l.status !== 'cancelled');
  if (vivas.some((l) => l.status === 'approved' && l.paidAt)) return 'pagada';
  if (vivas.some((l) => l.status === 'approved')) return 'en_proceso';
  if (vivas.some((l) => l.status === 'draft')) return 'en_borrador';
  return 'sin_liquidar';
}

export const PAYOUT_STATE_LABEL: Record<PayoutState, string> = {
  pagada: 'Pagada al comercio',
  en_proceso: 'En una dispersión aprobada, sin confirmar el pago',
  en_borrador: 'En un borrador de dispersión',
  sin_liquidar: 'Todavía no entra a una dispersión',
};

const PARTE_SIN_PAGO = new Set(['cancelled', 'returned']);

/** Cómo va el pago a los comercios de un pedido entero, para la lista de Pagos. */
export type OrderPayoutState = 'pagado' | 'parcial' | 'en_proceso' | 'pendiente' | 'no_aplica';

export const ORDER_PAYOUT_STATES: OrderPayoutState[] = ['pagado', 'parcial', 'en_proceso', 'pendiente', 'no_aplica'];

export const ORDER_PAYOUT_LABEL: Record<OrderPayoutState, string> = {
  pagado: 'Pagado al comercio',
  parcial: 'Pagado en parte',
  en_proceso: 'En dispersión',
  pendiente: 'Por dispersar',
  no_aplica: 'No aplica',
};

/**
 * Junta el estado de cada parte del pedido. Las partes canceladas o devueltas no
 * se le pagan a nadie y no cuentan. Un intento de pago no aprobado no movió
 * plata: `no_aplica`, igual que un pedido con todas sus partes cerradas.
 */
export function orderPayoutState(
  parts: Pick<DetailPart, 'status' | 'payouts'>[],
  { paymentApproved }: { paymentApproved: boolean }
): OrderPayoutState {
  if (!paymentApproved) return 'no_aplica';
  const vivas = parts.filter((p) => !PARTE_SIN_PAGO.has(p.status));
  if (vivas.length === 0) return 'no_aplica';
  const estados = vivas.map((p) => payoutState(p.payouts));
  const pagadas = estados.filter((e) => e === 'pagada').length;
  if (pagadas === estados.length) return 'pagado';
  if (pagadas > 0) return 'parcial';
  if (estados.some((e) => e === 'en_proceso' || e === 'en_borrador')) return 'en_proceso';
  return 'pendiente';
}

/**
 * Lo que le toca a un comercio por su parte: sus productos y, si entregó con su
 * domiciliario y el comprador lo pagó con el pedido, ese domicilio completo. Una
 * parte cancelada o devuelta no se le paga.
 */
export function storeEntitlement(part: Pick<DetailPart, 'status' | 'subtotal'>, storeDeliveryInTotal: number): number {
  if (PARTE_SIN_PAGO.has(part.status)) return 0;
  return part.subtotal + storeDeliveryInTotal;
}

export const CREDIT_MOVEMENT_LABEL: Record<string, string> = {
  refund: 'Devolución al saldo a favor',
  redemption: 'Apartado para pagar este pedido',
  release: 'Liberado: el pedido no se pagó',
  adjustment: 'Ajuste manual',
};

export interface MoneyFlow {
  cobrado: number;
  pagadoConSaldo: number;
  pagadoPorPasarela: number;
  devueltoASaldo: number;
  devueltoEnDinero: number;
  /** Lo que les toca a los comercios: sus partes menos los descuentos por devoluciones que asumen. */
  paraComercios: number;
  pagadoAComercios: number;
  pendienteAComercios: number;
  /** Lo que cobra Pibox: todo el domicilio, salvo que el pedido se haya cerrado sin salir con el mensajero. */
  domicilioPibox: number;
  /** Cobrado de partes canceladas o devueltas, o de un domicilio que no se usó, y no devuelto: sin destino. */
  sinDestino: number;
  /** Devoluciones que paga MercaMesa además de sus comisiones: productos que igual se le pagan al comercio o domicilio que Pibox igual cobró. */
  asumidoPorMercaMesa: number;
  /** Lo que le queda a MercaMesa. Negativo cuando asumió más de lo que cobró en comisiones. */
  paraMercaMesa: number;
  /** `paraMercaMesa` coincide con sus comisiones, menos lo devuelto de ellas y lo que asumió. */
  cuadra: boolean;
  diferencia: number;
  /** El pedido se pagó. Si no, no hubo plata que repartir y todo va en cero. */
  pagado: boolean;
}

const CERRADA = new Set(['cancelled', 'returned']);

/**
 * A dónde fue la plata del pedido.
 *
 * - Un comercio cobra sus partes vivas, menos los descuentos de las devoluciones que asume.
 * - Pibox cobra el domicilio, salvo que todo el pedido se haya cerrado sin salir con el mensajero.
 * - Lo cobrado por partes cerradas, o por un domicilio que no se usó, y que no se le devolvió al comprador queda
 *   **sin destino**: hay que devolverlo (MM-2026-001019).
 * - Una devolución de algo que igual se le paga al comercio, o de un domicilio que Pibox igual cobró, la **asume
 *   MercaMesa**, salvo que la asuma el comercio (MM-2026-001091).
 *
 * Lo de MercaMesa sale por resta y se compara con sus comisiones menos lo devuelto de ellas y lo que asumió: si no
 * coinciden, se muestra la diferencia en vez de esconderla.
 *
 * Un pedido sin pago aprobado no cobró nada: su total es lo que se iba a cobrar, y el saldo que apartó volvió al
 * comprador al vencer.
 */
export function moneyFlow(
  m: DetailMoney,
  parts: DetailPart[],
  refunds: DetailRefund[],
  options: { paid: boolean } = { paid: true }
): MoneyFlow {
  if (!options.paid) {
    return {
      cobrado: 0,
      pagadoConSaldo: 0,
      pagadoPorPasarela: 0,
      devueltoASaldo: 0,
      devueltoEnDinero: 0,
      paraComercios: 0,
      pagadoAComercios: 0,
      pendienteAComercios: 0,
      domicilioPibox: 0,
      sinDestino: 0,
      asumidoPorMercaMesa: 0,
      paraMercaMesa: 0,
      cuadra: true,
      diferencia: 0,
      pagado: false,
    };
  }

  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const cobrado = m.total + m.addressChangeFee;

  // Las devoluciones de un cambio de dirección solo ajustan el domicilio: el que
  // le toca a Pibox es el del pedido, más lo cobrado por cambios, menos lo que
  // volvió por ellos. No son algo que asuma MercaMesa.
  const deCambio = refunds.filter((r) => r.origin === 'address_change');
  const otras = refunds.filter((r) => r.origin !== 'address_change');
  const domicilio = m.deliveryFee + m.addressChangeFee - sum(deCambio.map((r) => r.delivery));

  const devueltoASaldo = sum(refunds.filter((r) => r.method === 'credit').map((r) => r.total));
  const devueltoEnDinero = sum(refunds.filter((r) => r.method !== 'credit').map((r) => r.total));

  // El domicilio del comercio va en la parte de él; nunca hay más de una con domiciliario propio.
  const conDomicilio = parts.length === 1 ? m.storeDeliveryInTotal : 0;
  const cargos = refunds.filter((r) => r.charge && !r.charge.voided);

  let paraComercios = 0;
  let pagadoAComercios = 0;
  for (const p of parts) {
    const toca = storeEntitlement(p, conDomicilio);
    paraComercios += toca;
    if (payoutState(p.payouts) === 'pagada') pagadoAComercios += toca;
  }
  for (const r of cargos) {
    paraComercios -= r.charge!.amount;
    if (payoutState(r.charge!.payouts) === 'pagada') pagadoAComercios -= r.charge!.amount;
  }

  const cerradas = parts.filter((p) => CERRADA.has(p.status));
  const idsCerradas = new Set(cerradas.map((p) => p.id).filter(Boolean));
  const todoCerrado = parts.length > 0 && cerradas.length === parts.length;
  const salioElMensajero = parts.some((p) => p.dispatched);
  const domicilioSinUsar = todoCerrado && !salioElMensajero;

  // De una parte cerrada; sin parte, del pedido completo, que solo cuenta si todo se cerró.
  const deCerrada = (r: DetailRefund) => (r.storeOrderId ? idsCerradas.has(r.storeOrderId) : todoCerrado);
  const devueltoDomicilio = sum(otras.map((r) => r.delivery));

  const sinDestinoProductos = Math.max(
    0,
    sum(cerradas.map((p) => p.subtotal)) - sum(otras.filter(deCerrada).map((r) => r.products))
  );
  const sinDestinoDomicilio = domicilioSinUsar ? Math.max(0, domicilio - devueltoDomicilio) : 0;
  const domicilioPibox = domicilioSinUsar ? 0 : domicilio;

  const asumidoProductos = sum(
    otras
      .filter((r) => !deCerrada(r))
      .map((r) => (r.charge && !r.charge.voided ? Math.max(0, r.products - r.charge.amount) : r.products))
  );
  const asumidoDomicilio = domicilioSinUsar ? 0 : devueltoDomicilio;
  const asumidoPorMercaMesa = asumidoProductos + asumidoDomicilio;

  const sinDestino = sinDestinoProductos + sinDestinoDomicilio;
  const paraMercaMesa = cobrado - devueltoASaldo - devueltoEnDinero - paraComercios - domicilioPibox - sinDestino;

  const esperado =
    m.serviceCommission +
    m.platformCommission +
    m.messages -
    sum(otras.map((r) => r.serviceCommission + r.platformCommission + r.messages)) -
    asumidoPorMercaMesa;

  return {
    cobrado,
    pagadoConSaldo: m.creditApplied,
    pagadoPorPasarela: cobrado - m.creditApplied,
    devueltoASaldo,
    devueltoEnDinero,
    paraComercios,
    pagadoAComercios,
    pendienteAComercios: paraComercios - pagadoAComercios,
    domicilioPibox,
    sinDestino,
    asumidoPorMercaMesa,
    paraMercaMesa,
    cuadra: Math.round(paraMercaMesa - esperado) === 0,
    diferencia: paraMercaMesa - esperado,
    pagado: true,
  };
}
