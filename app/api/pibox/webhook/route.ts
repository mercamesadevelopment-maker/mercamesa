import { NextResponse } from 'next/server';
import {
  PIBOX_WEBHOOK_EVENT,
  piboxBookingStatusToOrderStatus,
  piboxPackageStatusToOrderStatus,
  piboxBookingStatusNeedsAttention,
  piboxBookingIsClosed,
  buildBookingStatusNote,
  buildPackageStatusNote,
  PIBOX_BOOKING_STATUS,
  PIBOX_BOOKING_STATUS_LABEL,
  bookingEventTime,
  isForwardPackageStatus,
} from '@/lib/pibox';
import {
  addBookingAlias,
  applyStatusToOwner,
  claimBookingEvent,
  noteClosedBooking,
  ownerOf,
  recordBookingEvent,
  resolveBooking,
  resolvePackage,
  storeOrderIdsOf,
  type BookingOwner,
} from '@/lib/pibox/services/sync.service';
import { notifyMarketplaceStaffOfOrder } from '@/lib/marketplace-staff/notify';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications/create-notification';
import type {
  PiboxBookingWebhookPayload,
  PiboxPackageWebhookPayload,
} from '@/lib/pibox';

/**
 * Receptor de eventos de Pibox.
 *
 * Autenticación: Pibox reenvía los headers que se declararon al registrar el
 * hook, así que se valida un secreto propio. Es el único mecanismo disponible
 * (no hay firma HMAC), pero es mejor que el precedente de zonapagos-callback,
 * que hoy no verifica nada.
 *
 * Ojo: la doc solo garantiza explícitamente el envío at-most-once (sin
 * reintentos) para el evento 2 (pre-paquetes), pero no promete reintentos para
 * los eventos 0 y 1 que sí consumimos. Se asume el peor caso y por eso existe
 * además el cron de reconciliación en /api/pibox/sync.
 */
export async function POST(request: Request) {
  try {
    const expectedSecret = process.env.PIBOX_WEBHOOK_SECRET;
    if (!expectedSecret) {
      console.error('PIBOX_WEBHOOK_SECRET no está configurado; se rechaza el evento.');
      return NextResponse.json({ error: 'Webhook no configurado' }, { status: 503 });
    }

    if (request.headers.get('x-pibox-secret') !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const payload = await request.json();
    const eventCd = payload?.event_cd;

    if (eventCd === PIBOX_WEBHOOK_EVENT.BOOKING_UPDATED) {
      await handleBookingEvent(payload as PiboxBookingWebhookPayload);
    } else if (eventCd === PIBOX_WEBHOOK_EVENT.PACKAGE_UPDATED) {
      await handlePackageEvent(payload as PiboxPackageWebhookPayload);
    } else {
      // Eventos que no consumimos (ej. pre-paquetes): se aceptan sin procesar
      // para que Pibox no los reintente ni los marque como fallidos.
      return NextResponse.json({ ignored: true }, { status: 200 });
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error procesando el evento';
    console.error('Error en webhook de Pibox:', message);
    // Se responde 200 igual: Pibox no reintenta, y un 500 solo dejaría el
    // evento perdido sin ganar nada. El cron de sync lo reconcilia después.
    return NextResponse.json({ received: false, error: message }, { status: 200 });
  }
}

async function handleBookingEvent(payload: PiboxBookingWebhookPayload) {
  const ref = await resolveBooking(payload.booking_id);
  // La hora del aviso, no la de la reserva (`bookingEventTime`).
  const eventAt = bookingEventTime(payload);

  // A la bitácora siempre, incluso si no se puede asociar o llega atrasado.
  await recordBookingEvent({
    storeOrderId: ref?.store_order_id ?? null,
    orderId: ref?.order_id ?? null,
    bookingId: ref?.booking_id ?? null,
    eventBookingId: payload.booking_id,
    packageId: null,
    eventCd: PIBOX_WEBHOOK_EVENT.BOOKING_UPDATED,
    statusCd: payload.status_cd ?? null,
    driverName: payload.driver?.name,
    driverPhone: payload.driver?.phone,
    vehiclePlates: payload.vehicle?.plates,
    relaunchedToId: payload.relaunched_to_id,
    eventCreatedAt: eventAt,
    payload,
  });

  if (!ref) {
    console.warn(`Evento de Pibox para un booking desconocido: ${payload.booking_id}`);
    return;
  }

  const bookingId = ref.booking_id;
  const owner = ownerOf(ref)!;

  // Picap relanza sobre la MISMA reserva: el id nuevo es interno suyo. Se
  // guarda como alias para reconocer los avisos que lleguen con él; no se crea
  // otra fila ni se cierra esta.
  if (payload.relaunched_to_id) {
    await addBookingAlias(bookingId, payload.relaunched_to_id);
  }

  // Pibox no promete el orden de los eventos: uno más viejo que el último
  // aplicado se descarta para no devolver la reserva a un estado anterior.
  if (!(await claimBookingEvent({ booking_id: bookingId }, eventAt))) {
    return;
  }

  const db = createSupabaseServiceClient();
  const closed = piboxBookingIsClosed(payload.status_cd);
  // Canceló el conductor: Picap ya está buscando otro, así que el que canceló
  // deja de mostrarse. Queda en la bitácora.
  const driverLeft = payload.status_cd === PIBOX_BOOKING_STATUS.CANCELED_BY_DRIVER;

  await db
    .from('pibox_bookings')
    .update({
      status_cd: payload.status_cd,
      ...(driverLeft
        ? { driver_name: null, driver_phone: null, vehicle_plates: null }
        : {
            // Solo si el evento trae conductor: uno sin `driver` no lo borra.
            ...(payload.driver
              ? { driver_name: payload.driver.name ?? null, driver_phone: payload.driver.phone ?? null }
              : {}),
            ...(payload.vehicle ? { vehicle_plates: payload.vehicle.plates ?? null } : {}),
          }),
      ...(payload.relaunched_to_id ? { relaunched_to_booking_id: payload.relaunched_to_id } : {}),
      // Sin conductor o cancelada: deja de ser la vigente, para poder pedir otra.
      ...(closed ? { is_active: false } : {}),
    })
    .eq('booking_id', bookingId);

  const note = buildBookingStatusNote(payload.status_cd, {
    driverName: payload.driver?.name,
    vehiclePlates: payload.vehicle?.plates,
  });

  // El pedido no se cancela con el mensajero: se queda en «Listo Recogida».
  if (closed) {
    await noteClosedBooking(owner, note);
  } else {
    await applyStatusToOwner(owner, piboxBookingStatusToOrderStatus(payload.status_cd), note);
  }

  if (piboxBookingStatusNeedsAttention(payload.status_cd)) {
    await notifyWhoRequested(
      owner,
      'Problema con el domicilio',
      `${PIBOX_BOOKING_STATUS_LABEL[payload.status_cd] || 'Estado inesperado'}. Revisa el pedido.`
    );
  }
}

async function handlePackageEvent(payload: PiboxPackageWebhookPayload) {
  const ref = await resolvePackage(payload.package_id);

  await recordBookingEvent({
    storeOrderId: ref?.store_order_id ?? null,
    orderId: ref?.order_id ?? null,
    bookingId: ref?.booking_id ?? null,
    eventBookingId: null,
    packageId: payload.package_id,
    eventCd: PIBOX_WEBHOOK_EVENT.PACKAGE_UPDATED,
    statusCd: payload.status_cd ?? null,
    eventCreatedAt: payload.created_at,
    payload,
  });

  if (!ref) {
    console.warn(`Evento de Pibox para un paquete desconocido: ${payload.package_id}`);
    return;
  }

  // El aviso del paquete no trae la hora del cambio (`created_at` es cuándo se
  // creó el paquete): no se compara con la hora de los avisos de la reserva, que
  // los dejaba a todos como atrasados. Solo se acepta un estado que avance; el
  // del pedido igual solo avanza (`isForwardOrderStatus`).
  const db = createSupabaseServiceClient();
  const { data: actual } = await db
    .from('pibox_bookings')
    .select('package_status_cd')
    .eq('booking_id', ref.booking_id)
    .maybeSingle();
  if (!isForwardPackageStatus(actual?.package_status_cd ?? null, payload.status_cd)) return;

  await db
    .from('pibox_bookings')
    .update({ package_status_cd: payload.status_cd })
    .eq('booking_id', ref.booking_id);

  await applyStatusToOwner(
    ownerOf(ref)!,
    piboxPackageStatusToOrderStatus(payload.status_cd),
    buildPackageStatusNote(payload.status_cd)
  );
}

/**
 * Avisa a quien pidió el mensajero cuando el domicilio necesita intervención:
 * el equipo de la tienda o, si la reserva es de un pedido de varias tiendas, el
 * equipo de la plaza (patinadores y logística), que es quien la tiene en la
 * bahía. Las tiendas ya entregaron lo suyo.
 */
async function notifyWhoRequested(owner: BookingOwner, title: string, message: string) {
  if ('orderId' in owner) {
    await notifyMarketplaceStaffOfOrder(owner.orderId, title, message);
    return;
  }
  for (const storeOrderId of await storeOrderIdsOf(owner)) {
    await notifyStoreMembers(storeOrderId, title, message);
  }
}

/** Avisa a los miembros de la tienda cuando el domicilio necesita intervención. */
async function notifyStoreMembers(storeOrderId: string, title: string, message: string) {
  const supabase = createSupabaseServiceClient();

  const { data: storeOrder } = await supabase
    .from('store_orders')
    .select('store_id')
    .eq('id', storeOrderId)
    .single();

  if (!storeOrder) return;

  const { data: members } = await supabase
    .from('store_members')
    .select('user_id')
    .eq('store_id', storeOrder.store_id);

  const recipientUserIds = (members || []).map((m) => m.user_id);
  if (recipientUserIds.length === 0) return;

  await createNotification({
    type: 'delivery_update',
    title,
    message,
    entityType: 'store_order',
    entityId: storeOrderId,
    recipientUserIds,
  });
}
