import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * El aviso de un pedido cancelado completo de una vez: uno solo, del pedido
 * (`store_order_id` nulo), en vez de uno por parte. Las partes se cancelaron con
 * `aviso_del_pedido` y no avisan solas. Si ya existe (un reintento), no hace nada.
 *
 * Para el pedido sin pagar lo inserta `cancelar_pedido_sin_pagar` en la base.
 */
export async function recordWholeOrderCancelAviso(service: SupabaseClient<any>, orderId: string): Promise<void> {
  const { error } = await service
    .from('whatsapp_events')
    .insert({ event_type: 'parte_estado', order_id: orderId, store_order_id: null, status_to: 'cancelled' });
  // `whatsapp_events_unico` es un índice con `coalesce`: PostgREST no lo toma
  // como `onConflict`. El duplicado (23505) es un reintento: ya está.
  if (error && error.code !== '23505') throw new Error(`No se pudo registrar el aviso de la cancelación: ${error.message}`);
}
