/**
 * Revisión de la cuenta de pago de un comercio después de verificada:
 * - `correctBankAccount`: MercaMesa corrige un dato contra el certificado
 *   bancario. Queda una fila nueva, verificada (`corregir_cuenta_bancaria`).
 * - `requestBankAccountCorrection`: se le pide al comercio que la corrija. La
 *   cuenta pasa a `rejected` con el motivo y no entra a dispersiones hasta que
 *   registre la corregida y se verifique.
 *
 * En los dos casos el equipo del comercio recibe un aviso en la campana y un correo.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications/create-notification';
import { storeTeamIds } from '@/lib/notifications/recipients';
import { sendEmail, storeBankAccountReviewEmail } from '@/lib/email/resend';
import { getPublicAppUrl } from '@/lib/env';
import { changedBankFields, parseBankAccountInput, type BankAccountData } from './bank-account-rules';
import { sellerBankAccountPath } from './bank-account-paths';

export class BankAccountReviewError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}


const COLUMNAS_DATOS =
  'id, store_id, is_current, status, payment_method, breb_key, breb_key_type, bank_code, account_kind, account_number, bbva_office_code, holder_document_type, holder_document_number, holder_document_dv, holder_name, holder_address, holder_email';

async function cuentaVigente(supabase: SupabaseClient<any>, id: string) {
  const { data } = await supabase.from('store_bank_accounts').select(COLUMNAS_DATOS).eq('id', id).maybeSingle();
  if (!data) throw new BankAccountReviewError('La cuenta no existe.', 404);
  if (!data.is_current) throw new BankAccountReviewError('Esta cuenta ya no es la vigente del comercio.', 409);
  return data as BankAccountData & { id: string; store_id: string; status: string };
}

/**
 * Corrige un dato de la cuenta vigente. `supabase` es el cliente con la sesión
 * de quien corrige: la función de la base comprueba su permiso y lo deja como
 * quien verificó.
 */
export async function correctBankAccount(
  supabase: SupabaseClient<any>,
  id: string,
  body: Record<string, unknown>,
  note: string
): Promise<{ id: string; changed: string[] }> {
  const nota = note.trim();
  if (!nota) throw new BankAccountReviewError('Escribe qué se corrigió y contra qué documento.', 400);

  const leida = parseBankAccountInput(body);
  if ('error' in leida) throw new BankAccountReviewError(leida.error, 400);

  const actual = await cuentaVigente(supabase, id);
  const cambios = changedBankFields(actual, leida.data);
  if (cambios.length === 0) throw new BankAccountReviewError('No cambiaste ningún dato de la cuenta.', 400);

  const { data: nueva, error } = await supabase.rpc('corregir_cuenta_bancaria', {
    p_cuenta: id,
    p_datos: leida.data,
    p_nota: nota,
  });
  if (error) {
    const permiso = error.code === '42501';
    throw new BankAccountReviewError(
      permiso ? 'No tienes permisos para corregir cuentas bancarias.' : error.message,
      permiso ? 403 : 400
    );
  }

  await notifyStoreBankAccount(actual.store_id, 'corrected', `Se corrigió: ${cambios.join(', ')}. ${nota}`);
  return { id: String(nueva), changed: cambios };
}

/**
 * Le pide al comercio que corrija su cuenta. Usa el mismo rechazo de la
 * verificación, que vale también sobre una cuenta ya verificada.
 */
export async function requestBankAccountCorrection(supabase: SupabaseClient<any>, id: string, reason: string): Promise<void> {
  const motivo = reason.trim();
  if (!motivo) throw new BankAccountReviewError('Escribe qué hay que corregir, para que el comercio lo sepa.', 400);

  const actual = await cuentaVigente(supabase, id);
  const { error } = await supabase
    .from('store_bank_accounts')
    .update({ status: 'rejected', rejection_reason: motivo, verified_by: null, verified_at: null })
    .eq('id', id);
  if (error) throw new BankAccountReviewError('No se pudo actualizar el estado de la cuenta.', 500);

  await notifyStoreBankAccount(actual.store_id, 'correction_requested', motivo);
}

/**
 * Aviso al equipo del comercio: en la campana y por correo. Un aviso que no sale
 * no deshace la revisión: queda en el registro del servidor.
 */
export async function notifyStoreBankAccount(
  storeId: string,
  kind: 'corrected' | 'correction_requested',
  detail: string
): Promise<void> {
  try {
    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
    const [equipo, { data: tienda }] = await Promise.all([
      storeTeamIds(service, storeId),
      service.from('stores').select('name').eq('id', storeId).maybeSingle(),
    ]);
    if (equipo.length === 0) return;
    const storeName = tienda?.name ?? 'tu comercio';

    await createNotification({
      type: kind === 'corrected' ? 'bank_account_corrected' : 'bank_account_correction_requested',
      title: kind === 'corrected' ? 'Corregimos un dato de tu cuenta bancaria' : 'Hay algo por corregir en tu cuenta bancaria',
      message:
        kind === 'corrected'
          ? `${detail} Tu cuenta sigue verificada.`
          : `${detail} Mientras no la corrijas no podemos pagarte.`,
      entityType: 'store_bank_account',
      entityId: storeId,
      recipientUserIds: equipo,
    });

    const { data: perfiles } = await service.from('profiles').select('email').in('id', equipo);
    const html = storeBankAccountReviewEmail({
      kind,
      storeName,
      detail,
      url: `${getPublicAppUrl()}${sellerBankAccountPath(storeId)}`,
    });
    const asunto =
      kind === 'corrected'
        ? 'Corregimos un dato de tu cuenta bancaria en MercaMesa'
        : 'Revisamos tu cuenta bancaria en MercaMesa: hay algo por corregir';
    await Promise.allSettled(
      (perfiles ?? [])
        .map((p: any) => p.email)
        .filter(Boolean)
        .map((to: string) => sendEmail({ to, subject: asunto, html }))
    );
  } catch (error) {
    console.error('bank-account-review: no se pudo avisar al comercio', error);
  }
}
