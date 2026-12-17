import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingOwner } from '@/lib/pibox/services/sync.service';
import type { RevertBooking } from './revert-courier';

/**
 * La reserva de Pibox vigente de una parte, o la del pedido entero si es de
 * varias tiendas (sale un solo mensajero desde la bahía). Vigente es
 * `is_active`: una reserva cerrada sin conductor o cancelada no cuenta.
 */
export async function activeBookingOfPart(
  service: SupabaseClient<any>,
  part: { id: string; order_id: string; fulfillment: string | null }
): Promise<{ owner: BookingOwner; booking: RevertBooking } | null> {
  const owner: BookingOwner = part.fulfillment === 'consolidated' ? { orderId: part.order_id } : { storeOrderId: part.id };
  const columna = 'orderId' in owner ? 'order_id' : 'store_order_id';
  const valor = 'orderId' in owner ? owner.orderId : owner.storeOrderId;
  const { data, error } = await service
    .from('pibox_bookings')
    .select('booking_id, relaunched_to_booking_id, status_cd')
    .eq(columna, valor)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo revisar el domiciliario: ${error.message}`);
  return data ? { owner, booking: data as RevertBooking } : null;
}
