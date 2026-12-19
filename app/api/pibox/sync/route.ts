import { NextResponse } from 'next/server';
import {
  getBooking,
  isPiboxEnabled,
  piboxBookingStatusToOrderStatus,
  piboxPackageStatusToOrderStatus,
  buildBookingStatusNote,
  buildPackageStatusNote,
  extractFirstPackage,
  piboxBookingIsClosed,
} from '@/lib/pibox';
import {
  persistBookingSnapshot,
  applyStatusToOwner,
  noteClosedBooking,
  ownerOf,
  storeOrderIdsOf,
} from '@/lib/pibox/services/sync.service';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { settlePendingAddressChanges } from '@/lib/orders/address-change';

/** Estados en los que la orden ya no espera nada del mensajero. */
const TERMINAL_STATUSES = ['delivered', 'cancelled', 'returned'];

/**
 * Cron de reconciliación: vuelve a consultar en Pibox los domicilios activos.
 *
 * Existe porque Pibox no promete reintentos de webhook: la doc declara el envío
 * at-most-once para pre-paquetes (ver docs/webhooksPicap.MD) y no garantiza
 * reintentos para los eventos 0 y 1, así que un endpoint caído puede perder
 * eventos. Aplica exactamente el mismo mapeo de estados que el webhook, usando
 * las mismas funciones puras, para que no haya dos lógicas divergentes.
 *
 * Se protege con CRON_SECRET, igual que el cron de zonapagos-sonda.
 */
export async function POST(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get('authorization');

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Cambios de dirección: vence los que no se pagaron y aplica los pagados
    // que nadie aplicó. Va antes del corte por Pibox apagado: un cambio sin
    // mensajero pedido igual tiene que aplicarse.
    const cambiosDeDireccion = await settlePendingAddressChanges(createSupabaseServiceClient() as any).catch((e) => {
      console.error('No se pudieron revisar los cambios de dirección:', e);
      return null;
    });

    if (!isPiboxEnabled()) {
      return NextResponse.json({ skipped: 'PIBOX_ENABLED=false', cambiosDeDireccion }, { status: 200 });
    }

    const supabase = createSupabaseServiceClient();

    const { data: activeBookings, error } = await supabase
      .from('pibox_bookings')
      .select('booking_id, store_order_id, order_id')
      .eq('is_active', true);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let checked = 0;
    let updated = 0;

    for (const row of activeBookings || []) {
      const owner = ownerOf(row);
      if (!owner) continue;

      // Se saltan las reservas cuyas partes ya llegaron todas a un estado final.
      const storeOrderIds = await storeOrderIdsOf(owner);
      if (storeOrderIds.length === 0) continue;

      const { data: partes } = await supabase.from('store_orders').select('status').in('id', storeOrderIds);
      if (!partes || partes.every((so) => TERMINAL_STATUSES.includes(so.status))) continue;

      try {
        const booking = await getBooking(row.booking_id);
        await persistBookingSnapshot(owner, booking);
        checked++;

        // Sin conductor o cancelada: el snapshot ya la dejó inactiva; el pedido
        // se queda en «Listo Recogida» con la nota. (Un relanzamiento no cierra
        // nada: Picap sigue usando la misma reserva.)
        if (piboxBookingIsClosed(booking.status_cd)) {
          await noteClosedBooking(owner, buildBookingStatusNote(booking.status_cd));
          continue;
        }

        // El estado del paquete es más específico que el del pedido, así que
        // manda cuando existe.
        const pkg = extractFirstPackage(booking);

        const changed = pkg
          ? await applyStatusToOwner(
              owner,
              piboxPackageStatusToOrderStatus(pkg.status_cd) ??
                piboxBookingStatusToOrderStatus(booking.status_cd),
              pkg
                ? buildPackageStatusNote(pkg.status_cd, {
                    notReceivedReasonCd: pkg.not_received_reason_cd,
                    canceledPickupReasonCd: pkg.canceled_pickup_reason_cd,
                  })
                : buildBookingStatusNote(booking.status_cd)
            )
          : await applyStatusToOwner(
              owner,
              piboxBookingStatusToOrderStatus(booking.status_cd),
              buildBookingStatusNote(booking.status_cd, {
                driverName: booking.driver?.name,
                vehiclePlates: booking.served_vehicle?.plates,
              })
            );

        if (changed) updated++;
      } catch (err) {
        console.error(`Error reconciliando el booking ${row.booking_id}:`, err);
      }
    }

    return NextResponse.json({ checked, updated, cambiosDeDireccion }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error en la reconciliación';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
