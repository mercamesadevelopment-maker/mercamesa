import { createHash } from 'node:crypto';
import { carrierOf, receiverOf, type ConsolidationConfig } from '@/lib/orders/consolidation';

/**
 * Las reglas de los avisos que Meteor consulta para enviar por WhatsApp. Puras:
 * sin base, para probarlas. La lectura está en `feed.ts`.
 */

export type AvisoTipo =
  | 'pedido_confirmado'
  | 'parte_estado'
  | 'domicilio_en_camino'
  | 'codigo_recogida'
  | 'domicilio_recogido'
  /** Al equipo de cada tienda del pedido, cuando se aprueba el pago. Sale del evento `pedido_confirmado`. */
  | 'pedido_nuevo_tienda'
  /** Un paquete cambió de manos: el patinador lo recogió (`recogida`) o logística lo recibió (`recepcion_bahia`). */
  | 'traspaso_registrado'
  /** Logística recibió la parte en mal estado. */
  | 'novedad_traspaso'
  /** Logística le entregó el pedido al domiciliario. */
  | 'salida_bahia'
  /** La parte quedó entregada: para su comercio. */
  | 'entrega_registrada'
  /** MercaMesa marcó como pagadas órdenes de una dispersión: para el comercio. No es de un pedido. */
  | 'pago_al_comercio'
  /** El comercio no tenía un producto y lo canceló: al comprador, con el saldo que se le abonó. `status_to` es la devolución. */
  | 'producto_cancelado';

/** A quién va el aviso, en el lenguaje de Meteor. */
export type RolDestinatario = 'comprador' | 'tendero' | 'logistica' | 'patinador';

/** La línea de WhatsApp desde la que escribe Meteor: compradores, o todos los demás. */
export function lineaFor(rol: RolDestinatario): 'compradores' | 'tenderos' {
  return rol === 'comprador' ? 'compradores' : 'tenderos';
}

/** Los avisos que van a quien entrega el paquete al mensajero, no al comprador. */
export const PICKUP_AVISOS = new Set<AvisoTipo>(['codigo_recogida']);

/**
 * Quién le entrega el paquete al mensajero, y por eso recibe el código de
 * recogida. Un pedido de una tienda lo entrega la tienda. Uno de varias tiendas
 * sale de la bahía: lo entrega logística si la plaza la tenía al crear el pedido;
 * si no, el patinador que dejó las partes; si no hay ninguno, los tenderos, que
 * las llevaron ellos mismos (`lib/orders/consolidation.ts`).
 */
export function pickupHandlerRole(
  fulfillment: string | null,
  cfg: ConsolidationConfig
): Exclude<RolDestinatario, 'comprador'> {
  if (fulfillment !== 'consolidated') return 'tendero';
  if (receiverOf(cfg) === 'logistics') return 'logistica';
  return carrierOf(cfg) === 'runner' ? 'patinador' : 'tendero';
}

/** Partes que no se avisan a la tienda: ya no van, o la tienda misma registró la venta. */
const PARTE_SIN_AVISO = new Set(['cancelled', 'returned']);

/**
 * Las partes de un pedido recién pagado que se le avisan a su tienda. Una venta
 * de mostrador no: la registró la misma tienda. Una parte cancelada o devuelta
 * cuando Meteor consulta, tampoco.
 */
export function partesParaAvisoDeTienda<T extends { status: string; inStore: boolean }>(parts: T[]): T[] {
  return parts.filter((p) => !p.inStore && !PARTE_SIN_AVISO.has(p.status));
}

/**
 * El `id` de un aviso que sale para varias personas (un evento, un aviso por
 * destinatario). Un UUID que siempre da lo mismo para el mismo par, para que
 * Meteor no lo envíe dos veces en un reintento, y que no deja ver el id de la
 * cuenta.
 */
export function avisoId(eventId: string, userId: string): string {
  const h = createHash('sha1').update(`${eventId}:${userId}`).digest('hex');
  return [h.slice(0, 8), h.slice(8, 12), `5${h.slice(13, 16)}`, ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16) + h.slice(17, 20), h.slice(20, 32)].join('-');
}

export interface EventRow {
  seq: number;
  id: string;
  event_type: AvisoTipo;
  /** Vacío solo en `pago_al_comercio`, que es de una dispersión y no de un pedido. */
  order_id: string | null;
  store_order_id: string | null;
  payout_id?: string | null;
  store_id?: string | null;
  status_to: string | null;
  created_at: string;
}

export const FEED_DEFAULT_LIMIT = 50;
export const FEED_MAX_LIMIT = 100;
/**
 * Solo se entregan los eventos con al menos este tiempo de creados. `seq` se
 * asigna al insertar, pero la fila se ve al confirmar la transacción: sin el
 * margen, un `seq` menor que se confirma un instante después que uno mayor
 * quedaría detrás del cursor de Meteor y no se entregaría nunca.
 */
export const VISIBILITY_DELAY_MS = 5_000;
/** La primera consulta (`desde=0`) trae solo lo de la última hora, no 7 días. */
export const FIRST_READ_WINDOW_MS = 60 * 60_000;

export type FeedQuery = { desde: number; limite: number };

export function parseFeedQuery(params: URLSearchParams): FeedQuery | { error: string } {
  const desdeRaw = params.get('desde') ?? '0';
  const limiteRaw = params.get('limite');
  if (!/^\d+$/.test(desdeRaw)) return { error: '`desde` debe ser el número que llegó en `siguiente`, o 0 la primera vez.' };
  if (limiteRaw !== null && !/^\d+$/.test(limiteRaw)) return { error: '`limite` debe ser un número entre 1 y 100.' };
  const limite = limiteRaw === null ? FEED_DEFAULT_LIMIT : Number(limiteRaw);
  if (limite < 1 || limite > FEED_MAX_LIMIT) return { error: '`limite` debe ser un número entre 1 y 100.' };
  return { desde: Number(desdeRaw), limite };
}

/** Qué eventos se pueden leer ahora: hasta `hasta`, y en la primera consulta desde hace una hora. */
export function feedWindow(desde: number, now: Date): { desdeFecha: string | null; hasta: string } {
  return {
    desdeFecha: desde === 0 ? new Date(now.getTime() - FIRST_READ_WINDOW_MS).toISOString() : null,
    hasta: new Date(now.getTime() - VISIBILITY_DELAY_MS).toISOString(),
  };
}

/**
 * El cursor que se le devuelve a Meteor. Avanza hasta el último evento leído,
 * se avise o no: uno que no se avisa no debe volver a leerse.
 */
export function nextCursor(desde: number, rows: Pick<EventRow, 'seq'>[]): number {
  return rows.reduce((max, r) => Math.max(max, Number(r.seq)), desde);
}

/**
 * En un pedido de varias tiendas sale un solo mensajero para todas. Avisar cada
 * parte que se empaca o se despacha serían hasta 18 mensajes por pedido: se
 * avisan la confirmación, el domicilio, la entrega (una sola, la base la junta)
 * y la cancelación o devolución de una parte.
 */
const CONSOLIDATED_SILENT = new Set(['packing', 'at_collection', 'dispatched']);

export function isNotifiable(ev: Pick<EventRow, 'event_type' | 'status_to'>, fulfillment: string | null): boolean {
  if (ev.event_type !== 'parte_estado') return true;
  if (fulfillment === 'consolidated') return !CONSOLIDATED_SILENT.has(ev.status_to ?? '');
  return true;
}

export interface Recipient {
  full_name: string | null;
  phone: string | null;
  phone_verified_at: string | null;
  whatsapp_notifications: boolean;
  is_active: boolean;
}

/** Por qué no se le avisa a esta persona, o `null` si sí. Igual para compradores y tenderos. */
export function skipReason(r: Recipient | null): 'sin_cuenta' | 'sin_telefono_verificado' | 'avisos_apagados' | null {
  if (!r || !r.is_active) return 'sin_cuenta';
  if (!r.phone || !r.phone_verified_at) return 'sin_telefono_verificado';
  if (!r.whatsapp_notifications) return 'avisos_apagados';
  return null;
}

/** Los avisos de traspaso: van a personas puntuales del pedido, no solo al comprador. */
export const HANDOFF_AVISOS = new Set<AvisoTipo>([
  'traspaso_registrado',
  'novedad_traspaso',
  'salida_bahia',
  'entrega_registrada',
]);

/** Lo que se sabe de una parte y su pedido para decidir quién recibe un aviso de traspaso. */
export interface HandoffFacts {
  buyerId: string;
  /** El equipo del comercio de la parte. */
  storeTeam: string[];
  /** El patinador que recogió la parte en el comercio, si lo hubo. */
  collectedBy: string | null;
  /** Quien la recibió en la bahía. */
  bayReceivedBy: string | null;
  /** Quien le entregó el pedido al domiciliario desde la bahía. */
  dispatchedBy: string | null;
}

export interface HandoffTarget {
  userId: string;
  rol: RolDestinatario;
}

/**
 * Quién recibe cada aviso de traspaso. Al domiciliario de Pibox no se le escribe:
 * no tiene cuenta ni teléfono verificado.
 *
 * - Recogida: el comercio, que entrega, y el patinador, que recibe.
 * - Recepción en bahía: quien la llevó (el patinador o, sin él, el comercio) y
 *   quien la recibió en logística.
 * - Novedad: el comprador, el comercio, el patinador y logística.
 * - Salida de bahía: quien despachó.
 * - Entrega registrada: el comercio.
 *
 * Una persona que cumple dos papeles recibe un solo aviso, con el primero.
 */
export function handoffTargets(ev: Pick<EventRow, 'event_type' | 'status_to'>, f: HandoffFacts): HandoffTarget[] {
  const comercio = f.storeTeam.map((userId) => ({ userId, rol: 'tendero' as const }));
  const patinador = f.collectedBy ? [{ userId: f.collectedBy, rol: 'patinador' as const }] : [];
  const bahia = f.bayReceivedBy ? [{ userId: f.bayReceivedBy, rol: 'logistica' as const }] : [];

  let targets: HandoffTarget[] = [];
  switch (ev.event_type) {
    case 'traspaso_registrado':
      targets =
        ev.status_to === 'recogida'
          ? [...comercio, ...patinador]
          : [...(patinador.length ? patinador : comercio), ...bahia];
      break;
    case 'novedad_traspaso':
      targets = [{ userId: f.buyerId, rol: 'comprador' }, ...comercio, ...patinador, ...bahia];
      break;
    case 'salida_bahia':
      targets = f.dispatchedBy ? [{ userId: f.dispatchedBy, rol: 'logistica' }] : [];
      break;
    case 'entrega_registrada':
      targets = comercio;
      break;
  }

  const vistos = new Set<string>();
  return targets.filter((t) => !vistos.has(t.userId) && vistos.add(t.userId));
}

/** Quién entrega y quién recibe en un traspaso, para que la plantilla lo nombre. */
export function handoffSides(
  statusTo: string | null,
  hasRunner: boolean
): { momento: 'recogida' | 'recepcion_bahia'; entrega: RolDestinatario; recibe: RolDestinatario } {
  if (statusTo === 'recogida') return { momento: 'recogida', entrega: 'tendero', recibe: 'patinador' };
  return { momento: 'recepcion_bahia', entrega: hasRunner ? 'patinador' : 'tendero', recibe: 'logistica' };
}

/** Quién canceló, en el lenguaje de Meteor. */
export type QuienCancelo = 'comercio' | 'comprador' | 'mercamesa';

const QUIEN: Record<string, QuienCancelo> = { store: 'comercio', buyer: 'comprador', admin: 'mercamesa' };

/** Lo que trae el aviso `parte_estado` con `cancelled`. */
export interface CancelacionAviso {
  /** `null` si la cancelación es anterior a que se guardara quién canceló. */
  quien: QuienCancelo | null;
  motivo: string | null;
  /** Lo abonado como saldo a favor por esta cancelación (0 si no estaba pagado). */
  saldo_abonado: number;
  /** Con esta cancelación ya no quedó ninguna parte en pie. */
  pedido_completo: boolean;
}

/** Una parte del pedido, para saber si una cancelación fue la que lo dejó sin nada en pie. */
export interface PartCancelState {
  status: string;
  cancelled_at: string | null;
}

/**
 * El bloque `cancelacion` del aviso. `actor` es `cancel_actor` de la parte o del
 * pedido; `refunds`, las devoluciones de esta cancelación.
 */
export function cancelacionView(f: {
  actor: string | null | undefined;
  reason: string | null | undefined;
  refunds: (number | string)[];
  parts: PartCancelState[];
  /**
   * Cuándo fue esta cancelación (la de la parte). Una parte cancelada después
   * no cuenta: Meteor puede leer el aviso cuando ya se canceló otra, y el de la
   * primera no debe decir que se canceló todo. `null` en el aviso del pedido
   * completo, o si no se sabe: se mira cómo está ahora.
   */
  at: string | null;
}): CancelacionAviso {
  const hasta = f.at ? new Date(f.at).getTime() : null;
  const fuera = (p: PartCancelState) =>
    (p.status === 'cancelled' || p.status === 'returned') &&
    (hasta === null || !p.cancelled_at || new Date(p.cancelled_at).getTime() <= hasta);
  return {
    quien: (f.actor && QUIEN[f.actor]) || null,
    motivo: f.reason?.trim() || null,
    saldo_abonado: f.refunds.reduce<number>((s, r) => s + Number(r), 0),
    pedido_completo: f.parts.length > 0 && f.parts.every(fuera),
  };
}
