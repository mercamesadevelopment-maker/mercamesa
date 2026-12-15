import type { SupabaseClient } from '@supabase/supabase-js';
import { requestBankAccountCorrection } from './bank-account-review';
import { MarkPaidError } from './mark-paid';
import { llaveListaParaPagar } from './breb-key';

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
): Promise<{ correctionRequested: boolean }> {
  const { data: cuenta, error } = await service.rpc('marcar_prueba_fallida', { p_item: itemId, p_actor: actorId });
  if (error) {
    if (error.message.includes('prueba_no_marcable')) {
      throw new MarkPaidError('Solo se marca como fallido un pago de prueba sin marcar de una dispersión aprobada.', 409);
    }
    throw new Error(`No se pudo marcar la prueba: ${error.message}`);
  }

  // Una llave Bre-B que no estaba inscrita no llega aunque esté bien: no se le pide
  // al comercio que la corrija. Queda sin prueba y la recibe cuando se inscriba.
  const { data: c } = await service
    .from('store_bank_accounts')
    .select('payment_method, status, is_current, bank_beneficiary_status')
    .eq('id', cuenta as string)
    .maybeSingle();
  const llaveSinInscribir =
    !!c &&
    !llaveListaParaPagar({
      paymentMethod: c.payment_method,
      status: c.status,
      isCurrent: c.is_current,
      bankBeneficiaryStatus: c.bank_beneficiary_status,
    });
  if (llaveSinInscribir) return { correctionRequested: false };

  await requestBankAccountCorrection(supabase, cuenta as string, MOTIVO_PRUEBA_FALLIDA);
  return { correctionRequested: true };
}
