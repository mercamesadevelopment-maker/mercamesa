import type { BuyerOrderDetail } from '@/lib/orders/buyer-orders';
import type { StoreQueuePart } from '@/lib/orders/store-queue';
import { ORDER_STATUS_LABELS } from '@/lib/orders/status-labels';
import { toOrderDetailView } from '@/lib/mcp/views';
import { avisoId, lineaFor, type CancelacionAviso, type EventRow, type Recipient, type RolDestinatario } from './rules';
import type { PickupRecipient } from './recipients';

/** Lo que se lee de la reserva de Pibox para los avisos con código. */
export interface BookingCodes {
  pickup_validation_code: string | null;
  validation_code: string | null;
  driver_name: string | null;
  vehicle_plates: string | null;
}

/**
 * Un aviso tal como lo recibe Meteor, para llenar su plantilla de WhatsApp.
 *
 * El pedido sale por la misma vista del MCP (`toOrderDetailView`), que nombra
 * campo por campo lo que se entrega: sin los códigos del domicilio y sin el
 * teléfono del conductor. Se le quita el historial de estados, que no hace falta
 * para un mensaje.
 *
 * El único código que lleva un aviso del comprador es el suyo, el de entrega, y
 * solo en `domicilio_recogido`: cuando el mensajero ya va hacia él.
 */
/** Lo que se canceló de un pedido y lo abonado, para `producto_cancelado`. */
export interface CancelledItems {
  productos: { nombre: string; cantidad: number; unidad: string }[];
  saldo_abonado: number;
}

export function toAviso(
  ev: EventRow,
  detail: BuyerOrderDetail,
  recipient: Recipient,
  partCode: string | null,
  booking: BookingCodes | null = null,
  cancelled: CancelledItems | null = null,
  cancelacion: CancelacionAviso | null = null
) {
  const pedido = toOrderDetailView(detail);
  const partes = pedido.partes.map(({ historial: _historial, ...p }) => p);
  const parte = partCode ? partes.find((p) => p.codigo === partCode) ?? null : null;
  // Un domicilio consolidado es del pedido completo y aparece en todas sus partes.
  const conDomicilio = ev.event_type === 'domicilio_en_camino' || ev.event_type === 'domicilio_recogido';
  const domicilio = conDomicilio ? (parte ?? partes.find((p) => p.domicilio))?.domicilio ?? null : null;

  return {
    id: ev.id,
    seq: Number(ev.seq),
    tipo: ev.event_type,
    // Desde qué línea de Meteor se escribe.
    linea: lineaFor('comprador'),
    ocurrio_en: ev.created_at,
    // En `producto_cancelado`, `status_to` es la devolución, no un estado.
    estado_nuevo:
      ev.status_to && ev.event_type !== 'producto_cancelado'
        ? { estado: ev.status_to, estado_texto: ORDER_STATUS_LABELS[ev.status_to] ?? ev.status_to }
        : null,
    parte: parte ? { codigo: parte.codigo, tienda: parte.tienda } : null,
    destinatario: { telefono: recipient.phone, nombre: recipient.full_name ?? '', rol: 'comprador' as const },
    pedido: { ...pedido, partes },
    ...(ev.event_type === 'producto_cancelado' ? { producto_cancelado: cancelled } : {}),
    // Quién canceló, por qué y cuánto se abonó. Sin `parte`, es el pedido
    // completo cancelado de una vez: un solo aviso con el total.
    ...(ev.event_type === 'parte_estado' && ev.status_to === 'cancelled' ? { cancelacion } : {}),
    domicilio: domicilio
      ? {
          seguimiento: domicilio.seguimiento,
          conductor: domicilio.conductor,
          placa: domicilio.placa,
          estado: domicilio.estado,
          minutos_estimados: domicilio.minutos_estimados,
          llega_hacia: domicilio.llega_hacia,
          ...(ev.event_type === 'domicilio_recogido' ? { codigo_entrega: booking?.validation_code ?? null } : {}),
        }
      : null,
  };
}

export interface PickupContext {
  orderCode: string;
  /** La parte de la reserva; `null` si el pedido sale consolidado de la bahía. */
  part: { codigo: string; tienda: string } | null;
  /** Las tiendas cuyo paquete recoge el mensajero. */
  tiendas: string[];
  booking: BookingCodes;
}

/**
 * El código de recogida, para quien le entrega el paquete al mensajero: la
 * tienda, o logística o el patinador en la bahía de la plaza. Un aviso por
 * persona. No lleva nada del comprador (ni dirección ni valores) ni su código
 * de entrega.
 */
export function toPickupCodeAviso(ev: EventRow, recipient: PickupRecipient, ctx: PickupContext) {
  return {
    id: avisoId(ev.id, recipient.id),
    seq: Number(ev.seq),
    tipo: ev.event_type,
    linea: lineaFor(recipient.rol),
    ocurrio_en: ev.created_at,
    destinatario: { telefono: recipient.phone, nombre: recipient.full_name ?? '', rol: recipient.rol },
    pedido: { codigo: ctx.orderCode },
    parte: ctx.part,
    tiendas: ctx.tiendas,
    recogida: {
      codigo: ctx.booking.pickup_validation_code,
      conductor: ctx.booking.driver_name,
      placa: ctx.booking.vehicle_plates,
      lugar: ctx.part ? ('tienda' as const) : ('bahia' as const),
    },
  };
}

/**
 * El pedido nuevo, para cada persona del equipo de la tienda, cuando se aprueba
 * el pago. Lo que necesita para empacar: los productos de su tienda con precio,
 * el total de su parte, las notas, si es refrigerado y el barrio. Del comprador
 * nada más: ni nombre, ni contacto, ni dirección. Sin códigos.
 */
export function toStoreNewOrderAviso(
  ev: EventRow,
  recipient: PickupRecipient,
  parte: StoreQueuePart & { storeName: string }
) {
  return {
    id: avisoId(ev.id, recipient.id),
    seq: Number(ev.seq),
    tipo: 'pedido_nuevo_tienda' as const,
    linea: lineaFor('tendero'),
    ocurrio_en: ev.created_at,
    destinatario: { telefono: recipient.phone, nombre: recipient.full_name ?? '', rol: 'tendero' as const },
    pedido: { codigo: parte.orderCode },
    parte: {
      codigo: parte.code,
      tienda: parte.storeName,
      barrio: parte.neighborhood,
      refrigerado: parte.refrigerated,
      varias_tiendas: parte.multiStore,
      // Sin notas es `null`, no texto vacío: así lo lee la plantilla.
      notas_del_comprador: parte.buyerNotes?.trim() || null,
      notas_de_empaque: parte.packingNotes?.trim() || null,
      productos: parte.products.map((i) => ({
        nombre: i.name,
        cantidad: i.quantity,
        unidad: i.unit,
        precio_unitario: i.unitPrice,
        total: i.total,
      })),
      total: parte.subtotal,
    },
  };
}

export interface HandoffContext {
  orderCode: string;
  /** La parte del aviso; `null` en la salida de bahía, que es del pedido completo. */
  part: { codigo: string; tienda: string } | null;
  /** En un traspaso: quién entregó y quién recibió. */
  traspaso: {
    momento: 'recogida' | 'recepcion_bahia';
    entrega: { rol: RolDestinatario; nombre: string };
    recibe: { rol: RolDestinatario; nombre: string };
  } | null;
  /** En la salida de bahía: las tiendas del paquete y el conductor. */
  salida: { tiendas: string[]; conductor: string | null; placa: string | null } | null;
  /** Lo que anotó logística al recibir. Solo para el equipo, no para el comprador. */
  observacion: string | null;
}

/**
 * Un aviso de traspaso, salida de bahía, entrega registrada o novedad, para una
 * persona. Sin códigos de Pibox. Al comprador solo le llega el pedido y la parte:
 * la observación de logística es para el equipo.
 */
export function toHandoffAviso(
  ev: EventRow,
  recipient: Recipient & { id: string },
  rol: RolDestinatario,
  ctx: HandoffContext
) {
  return {
    id: avisoId(ev.id, recipient.id),
    seq: Number(ev.seq),
    tipo: ev.event_type,
    linea: lineaFor(rol),
    ocurrio_en: ev.created_at,
    destinatario: { telefono: recipient.phone, nombre: recipient.full_name ?? '', rol },
    pedido: { codigo: ctx.orderCode },
    parte: ctx.part,
    traspaso: ev.event_type === 'traspaso_registrado' ? ctx.traspaso : null,
    salida: ev.event_type === 'salida_bahia' ? ctx.salida : null,
    novedad:
      ev.event_type === 'novedad_traspaso'
        ? { observacion: rol === 'comprador' ? null : ctx.observacion?.trim() || null }
        : null,
  };
}

export interface StorePayoutContext {
  consecutive: number | null;
  tienda: string;
  ordenes: { codigo: string | null; valor: number }[];
  descuentos: { codigo: string | null; valor: number }[];
}

/**
 * El pago al comercio: lo que MercaMesa marcó como pagado en un clic, para cada
 * persona del equipo del comercio. Sin datos bancarios.
 */
export function toStorePayoutAviso(ev: EventRow, recipient: Recipient & { id: string }, ctx: StorePayoutContext) {
  const total = [...ctx.ordenes, ...ctx.descuentos].reduce((s, l) => s + l.valor, 0);
  return {
    id: avisoId(ev.id, recipient.id),
    seq: Number(ev.seq),
    tipo: 'pago_al_comercio' as const,
    linea: lineaFor('tendero'),
    ocurrio_en: ev.created_at,
    destinatario: { telefono: recipient.phone, nombre: recipient.full_name ?? '', rol: 'tendero' as const },
    liquidacion: { consecutivo: ctx.consecutive, fecha: ev.created_at },
    tienda: ctx.tienda,
    ordenes: ctx.ordenes,
    descuentos: ctx.descuentos,
    total_pagado: total,
  };
}

export type Aviso =
  | ReturnType<typeof toStorePayoutAviso>
  | ReturnType<typeof toAviso>
  | ReturnType<typeof toPickupCodeAviso>
  | ReturnType<typeof toStoreNewOrderAviso>
  | ReturnType<typeof toHandoffAviso>;
