import type { SupabaseClient } from '@supabase/supabase-js';
import { checkTransition, courierOwnsStep, COURIER_OWNS_STATUS_MESSAGE } from './status-transitions';
import { activeBookingOfPart } from './part-booking';

export class StoreOrderStatusError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/**
 * Avanza el estado de la parte de una tienda y lo deja en el historial.
 *
 * Recibe el cliente de servicio: quien llama ya comprobó que la persona gestiona
 * esa tienda. Si la parte ya está en ese estado no escribe nada, salvo una nota
 * si viene (el historial es donde se audita, por ejemplo un fallo al pedir el
 * domicilio).
 *
 * Con mensajero de Picap vigente, «En camino» y «Entregado» los pone Picap: solo
 * el admin los da a mano (`courierOwnsStep`). `isAdmin` es obligatorio para que
 * ningún camino nuevo se lo salte.
 */
export async function changeStoreOrderStatus(
  service: SupabaseClient<any>,
  input: { storeOrderId: string; target: string; notes: string | null; actorId: string; isAdmin: boolean }
): Promise<{ changed: boolean }> {
  const { data: parte, error } = await service
    .from('store_orders')
    .select('id, order_id, status, orders ( delivery_mode, fulfillment )')
    .eq('id', input.storeOrderId)
    .maybeSingle();

  if (error) throw error;
  if (!parte) throw new StoreOrderStatusError('No encontramos ese pedido.', 404);

  // Con domiciliario propio del comercio se salta «Listo Recogida».
  const check = checkTransition(parte.status, input.target, (parte as any).orders?.delivery_mode);
  if (check.kind === 'invalid') throw new StoreOrderStatusError(check.reason, 409);

  if (check.kind === 'advance') {
    await assertCourierAllowsStep(service, parte as any, input.target, input.isAdmin);
  }

  if (check.kind === 'advance') {
    // El filtro por el estado leído evita pisar un cambio que llegó en medio
    // (otro miembro de la tienda, o el aviso de Pibox).
    const { data: actualizada, error: updateError } = await service
      .from('store_orders')
      .update({ status: input.target })
      .eq('id', input.storeOrderId)
      .eq('status', parte.status)
      .select('id');

    if (updateError) throw updateError;
    if (!actualizada?.length) {
      throw new StoreOrderStatusError('El pedido cambió mientras tanto. Recarga e intenta de nuevo.', 409);
    }
  } else if (!input.notes) {
    return { changed: false };
  }

  const { error: historyError } = await service.from('store_order_status_history').insert({
    store_order_id: input.storeOrderId,
    status: input.target,
    notes: input.notes,
    changed_by: input.actorId,
  });
  if (historyError) throw historyError;

  return { changed: check.kind === 'advance' };
}

/** Rechaza «En camino» o «Entregado» si los pone Picap (ver `courierOwnsStep`). */
export async function assertCourierAllowsStep(
  service: SupabaseClient<any>,
  parte: { id: string; order_id: string; orders?: { delivery_mode?: string | null; fulfillment?: string | null } | null },
  target: string,
  isAdmin: boolean
): Promise<void> {
  const mode = parte.orders?.delivery_mode;
  // Sin consulta cuando la regla no puede aplicar.
  if (!courierOwnsStep({ target, mode, hasActiveCourier: true, isAdmin })) return;
  const vigente = await activeBookingOfPart(service, {
    id: parte.id,
    order_id: parte.order_id,
    fulfillment: parte.orders?.fulfillment ?? null,
  });
  if (courierOwnsStep({ target, mode, hasActiveCourier: Boolean(vigente), isAdmin })) {
    throw new StoreOrderStatusError(COURIER_OWNS_STATUS_MESSAGE, 409);
  }
}
