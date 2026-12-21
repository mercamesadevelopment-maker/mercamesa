import { PIBOX_BOOKING_STATUS } from '@/lib/pibox/constants';

/**
 * Cuándo el comprador puede cambiar la dirección de un pedido ya pagado.
 * Puro, sin base: lo usan `address-change.ts` y sus pruebas.
 *
 * Pibox no edita reservas: cambiar la dirección con un mensajero pedido es
 * cancelar esa reserva y pedir otra. Eso solo se hace mientras nadie la aceptó.
 * Con un conductor asignado, en la plaza o con el paquete, cancelar lo deja sin
 * viaje y cambia los códigos de recogida y entrega: ahí ya no se puede.
 *
 * Cuenta el estado de AHORA, no si alguna vez hubo conductor: cuando uno acepta
 * y cancela, Pibox relanza y la reserva vuelve a buscar.
 */

/** Minutos por defecto, si no hay parámetro guardado. */
export const VENTANA_POR_DEFECTO_MIN = 5;
/** El parámetro admite de 1 a 30 minutos (lo exige también la base). */
export const VENTANA_MIN = 1;
export const VENTANA_MAX = 30;

export interface ReservaActual {
  booking_id: string;
  relaunched_to_booking_id: string | null;
  status_cd: number | null;
}

/** En qué va el domiciliario del pedido. */
export type EstadoDomiciliario = 'sin_reserva' | 'buscando' | 'con_conductor';

const BUSCANDO: number[] = [PIBOX_BOOKING_STATUS.SEARCHING_DRIVER, PIBOX_BOOKING_STATUS.SCHEDULED];
/** Una reserva cerrada sin conductor o cancelada: es como no tener. */
const CERRADA: number[] = [PIBOX_BOOKING_STATUS.EXPIRED_NO_DRIVER, PIBOX_BOOKING_STATUS.CANCELED_BY_PASSENGER];

export function estadoDomiciliario(reserva: ReservaActual | null): EstadoDomiciliario {
  if (!reserva) return 'sin_reserva';
  const status = reserva.status_cd ?? PIBOX_BOOKING_STATUS.SEARCHING_DRIVER;
  if (CERRADA.includes(status)) return 'sin_reserva';
  if (BUSCANDO.includes(status)) return 'buscando';
  // Canceló el conductor y Pibox relanzó: vuelve a buscar con el id nuevo.
  if (status === PIBOX_BOOKING_STATUS.CANCELED_BY_DRIVER && reserva.relaunched_to_booking_id) return 'buscando';
  return 'con_conductor';
}

/** El id que hay que cancelar: el relanzado, si lo hay. Cancelar el original no detiene esa búsqueda. */
export function reservaACancelar(reserva: ReservaActual): string {
  return reserva.relaunched_to_booking_id || reserva.booking_id;
}

export type MotivoSinCambio =
  | 'sin_pago'
  | 'mostrador'
  | 'cerrado'
  | 'con_conductor'
  | 'ventana_vencida';

export const MENSAJE_SIN_CAMBIO: Record<MotivoSinCambio, string> = {
  sin_pago: 'La dirección se puede cambiar cuando el pedido ya está pagado.',
  mostrador: 'Este pedido no tiene entrega a domicilio.',
  cerrado: 'Este pedido ya salió, se entregó o se canceló: la dirección ya no se puede cambiar.',
  con_conductor:
    'Ya hay un domiciliario asignado a tu pedido, así que la dirección no se puede cambiar desde aquí. Escríbenos y te ayudamos.',
  ventana_vencida:
    'El tiempo para cambiar la dirección ya pasó. Si necesitas cambiarla, escríbenos y te ayudamos.',
};

export interface PedidoParaCambio {
  paymentStatus: string;
  paidAt: string | null;
  deliveryAddressId: string | null;
  /** El estado de cada parte del pedido. */
  partStatuses: string[];
}

export type DecisionCambio =
  | { puede: true; segundosRestantes: number; domiciliario: Exclude<EstadoDomiciliario, 'con_conductor'> }
  | { puede: false; motivo: MotivoSinCambio; mensaje: string };

const PARTE_CERRADA = ['cancelled', 'returned'];
/** El paquete ya salió o llegó. */
const PARTE_EN_CAMINO = ['dispatched', 'delivered'];

const no = (motivo: MotivoSinCambio): DecisionCambio => ({ puede: false, motivo, mensaje: MENSAJE_SIN_CAMBIO[motivo] });

/**
 * Hasta cuándo se puede pedir el cambio, para que «Mis órdenes» sepa si mostrar
 * el enlace sin preguntarle al servidor por cada pedido. Es un filtro previo: la
 * decisión la toma `puedeCambiarDireccion` al abrir el cambio.
 */
export function cierreDeVentana(
  pedido: { paidAt: string | null; deliveryAddressId: string | null; paymentStatus: string },
  ventanaMin: number
): string | null {
  if (pedido.paymentStatus !== 'approved' || !pedido.paidAt || !pedido.deliveryAddressId) return null;
  return new Date(new Date(pedido.paidAt).getTime() + ventanaMin * 60_000).toISOString();
}

/** Los segundos que quedan de la ventana (0 si ya pasó). */
export function segundosRestantes(paidAt: string, ventanaMin: number, ahora: Date): number {
  const cierre = new Date(paidAt).getTime() + ventanaMin * 60_000;
  return Math.max(0, Math.floor((cierre - ahora.getTime()) / 1000));
}

/**
 * Si el pedido sigue en un estado en el que la dirección se puede cambiar, sin
 * mirar la ventana. Es lo que se vuelve a comprobar al aplicar un cambio pagado:
 * quien lo pidió a tiempo no pierde por lo que tarde la pasarela.
 */
export function pedidoAdmiteCambio(pedido: PedidoParaCambio, reserva: ReservaActual | null): DecisionCambio {
  if (pedido.paymentStatus !== 'approved' || !pedido.paidAt) return no('sin_pago');
  if (!pedido.deliveryAddressId) return no('mostrador');

  const vivas = pedido.partStatuses.filter((s) => !PARTE_CERRADA.includes(s));
  if (vivas.length === 0 || vivas.some((s) => PARTE_EN_CAMINO.includes(s))) return no('cerrado');

  const domiciliario = estadoDomiciliario(reserva);
  if (domiciliario === 'con_conductor') return no('con_conductor');

  return { puede: true, segundosRestantes: 0, domiciliario };
}

/** Si el comprador puede pedir un cambio de dirección ahora. */
export function puedeCambiarDireccion(input: {
  pedido: PedidoParaCambio;
  reserva: ReservaActual | null;
  ventanaMin: number;
  ahora: Date;
}): DecisionCambio {
  const base = pedidoAdmiteCambio(input.pedido, input.reserva);
  if (!base.puede) return base;

  const restantes = segundosRestantes(input.pedido.paidAt!, input.ventanaMin, input.ahora);
  if (restantes <= 0) return no('ventana_vencida');

  return { ...base, segundosRestantes: restantes };
}

export type Diferencia =
  | { tipo: 'igual'; monto: 0 }
  | { tipo: 'cobrar'; monto: number }
  | { tipo: 'devolver'; monto: number };

/** Lo que pasa con la plata del domicilio: se cobra (más caro), vuelve como saldo (más barato) o nada. */
export function diferenciaDeDomicilio(actual: number, nuevo: number): Diferencia {
  const d = Math.round(nuevo) - Math.round(actual);
  if (d > 0) return { tipo: 'cobrar', monto: d };
  if (d < 0) return { tipo: 'devolver', monto: -d };
  return { tipo: 'igual', monto: 0 };
}

/** El domicilio vigente: el del último cambio aplicado o, sin cambios, el del pedido. */
export function domicilioVigente(deliveryFee: number, cambiosAplicados: { new_fee: number; applied_at: string | null }[]): number {
  const ultimo = cambiosAplicados
    .filter((c) => c.applied_at)
    .sort((a, b) => b.applied_at!.localeCompare(a.applied_at!))[0];
  return ultimo ? Number(ultimo.new_fee) : Number(deliveryFee);
}

/** Valida el parámetro de minutos. Devuelve el mensaje del error, o null. */
export function validarVentana(minutos: unknown): string | null {
  if (typeof minutos !== 'number' || !Number.isInteger(minutos)) return 'Los minutos tienen que ser un número entero.';
  if (minutos < VENTANA_MIN || minutos > VENTANA_MAX) return `Los minutos van de ${VENTANA_MIN} a ${VENTANA_MAX}.`;
  return null;
}

/** «quedan 4 min» o, en el último minuto, «quedan 35 s». */
export function tiempoRestanteLabel(segundos: number): string {
  if (segundos >= 60) return `quedan ${Math.ceil(segundos / 60)} min`;
  return `quedan ${Math.max(0, segundos)} s`;
}
