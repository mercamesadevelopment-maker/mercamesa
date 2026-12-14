import type { SupabaseClient } from '@supabase/supabase-js';
import { requestBankAccountCorrection } from './bank-account-review';
import { MarkPaidError } from './mark-paid';

export const MOTIVO_PRUEBA_FALLIDA =
  'El pago de prueba que te enviamos no llegó a esta cuenta. Revisa el número, el tipo de cuenta y el titular.';

/**
 * El pago de prueba no llegó: la línea queda fallida y al comercio se le pide
 * corregir la cuenta, con el mismo aviso de campana y correo de una corrección.
 * Cuando registre la cuenta corregida, esa necesitará su propia prueba.
 *
 * `supabase` es el cliente de quien marca: pedir la corrección pasa por sus permisos.
 */
export async function markTestFailed(
  supabase: SupabaseClient<any>,
  service: SupabaseClient<any>,
  itemId: string,
  actorId: string
): Promise<void> {
  const { data: cuenta, error } = await service.rpc('marcar_prueba_fallida', { p_item: itemId, p_actor: actorId });
  if (error) {
    if (error.message.includes('prueba_no_marcable')) {
      throw new MarkPaidError('Solo se marca como fallido un pago de prueba sin marcar de una dispersión aprobada.', 409);
    }
    throw new Error(`No se pudo marcar la prueba: ${error.message}`);
  }
  await requestBankAccountCorrection(supabase, cuenta as string, MOTIVO_PRUEBA_FALLIDA);
}
