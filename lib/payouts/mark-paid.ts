import type { SupabaseClient } from '@supabase/supabase-js';
import { createNotification } from '@/lib/notifications/create-notification';
import { storeTeamIds } from '@/lib/notifications/recipients';
import { paidNotificationMessage, testPaidNotificationMessage, type MarkPaidInput } from './mark-paid-rules';

export class MarkPaidError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export interface MarkPaidResult {
  stores: { storeId: string; orders: number; amount: number }[];
}

/**
 * Marca como pagadas órdenes de una dispersión aprobada (`marcar_dispersion_pagada`),
 * que además deja el aviso de Meteor por comercio, y avisa en la campana al
 * equipo de cada comercio. En una dispersión de prueba, la campana dice que la
 * cuenta quedó validada, y no hay aviso de Meteor.
 */
export async function markPayoutPaid(
  service: SupabaseClient<any>,
  payoutId: string,
  input: MarkPaidInput,
  actorId: string
): Promise<MarkPaidResult> {
  const { data, error } = await service.rpc('marcar_dispersion_pagada', {
    p_payout: payoutId,
    p_items: 'all' in input ? null : input.itemIds,
    p_actor: actorId,
  });

  if (error) {
    if (error.message.includes('dispersion_no_existe')) throw new MarkPaidError('La dispersión no existe.', 404);
    if (error.message.includes('dispersion_no_aprobada')) {
      throw new MarkPaidError('Solo se marcan como pagadas las órdenes de una dispersión aprobada.', 409);
    }
    throw new Error(`No se pudo marcar como pagado: ${error.message}`);
  }

  const stores = ((data ?? []) as { store_id: string; orders: number; amount: number | string }[]).map((r) => ({
    storeId: r.store_id,
    orders: Number(r.orders),
    amount: Number(r.amount),
  }));

  if (stores.length > 0) {
    const { data: payout } = await service.from('payouts').select('consecutive, kind').eq('id', payoutId).maybeSingle();
    const esPrueba = payout?.kind === 'test';
    for (const s of stores) {
      try {
        await createNotification({
          type: 'payment',
          title: esPrueba ? 'Tu cuenta quedó validada' : 'Te pagamos',
          message: esPrueba
            ? testPaidNotificationMessage(s.amount)
            : paidNotificationMessage(payout?.consecutive ?? null, s.orders, s.amount),
          entityType: 'store_payout',
          entityId: payoutId,
          createdBy: actorId,
          recipientUserIds: await storeTeamIds(service, s.storeId),
        });
      } catch (err) {
        // La campana no bloquea: el pago ya quedó marcado y el aviso de Meteor, guardado.
        console.error('[payouts] no se pudo avisar en la campana', err);
      }
    }
  }

  return { stores };
}
