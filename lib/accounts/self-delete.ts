import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveRoleKey, type RoleKey } from '@/lib/auth/roles';
import { accountDeletionRequestedEmail, sendEmail } from '@/lib/email/resend';
import { createNotification } from '@/lib/notifications/create-notification';
import { activeAccountingIds } from '@/lib/notifications/recipients';
import { formatCOP } from '@/lib/utils/format';
import { anonymizeAccount } from './anonymize-account';
import { afterDeletion, createDeletionRequest, openDeletionRequest } from './deletion-requests';
import {
  pendingOrderCount,
  SELF_DELETION_DEACTIVATION_REASON,
  selfDeletionBlock,
  type SelfDeletionBlock,
} from './self-deletion-rules';

/**
 * El comprador elimina su propia cuenta desde Mi Cuenta.
 *
 * Sin saldo a favor, la cuenta se suprime de una vez (`anonymizeAccount`). Con
 * saldo, queda una solicitud para que Contabilidad le devuelva el dinero, y la
 * cuenta se inactiva mientras tanto para que no lo gaste ni compre; se suprime
 * cuando Contabilidad registra la devolución (`registerCreditRefundAndDelete`).
 */

/** El rol de la interfaz, leído de la base: nunca el que mande el navegador. */
export async function loadRoleKey(service: SupabaseClient<any>, userId: string): Promise<RoleKey> {
  const { data } = await service.from('profiles').select('buyer_type, roles ( name )').eq('id', userId).maybeSingle();
  return resolveRoleKey((data?.roles as unknown as { name: string } | null)?.name, data?.buyer_type);
}

export interface SelfDeletionStatus {
  balance: number;
  block: SelfDeletionBlock | null;
}

export async function selfDeletionStatus(
  service: SupabaseClient<any>,
  userId: string,
  role: RoleKey
): Promise<SelfDeletionStatus> {
  const [{ data: saldo, error }, { data: pedidos }, abierta] = await Promise.all([
    service.rpc('buyer_credit_balance', { p_buyer: userId }),
    service.from('orders').select('status, payment_status').eq('buyer_id', userId),
    openDeletionRequest(service, userId),
  ]);
  if (error) throw new Error(`No se pudo leer el saldo: ${error.message}`);

  return {
    balance: Number(saldo ?? 0),
    block: selfDeletionBlock({ role, pendingOrders: pendingOrderCount(pedidos ?? []), hasOpenRequest: !!abierta }),
  };
}

export type SelfDeletionResult =
  | { ok: true; kind: 'deleted' }
  | { ok: true; kind: 'requested'; balance: number }
  | { ok: false; status: number; message: string };

export async function deleteOwnAccount(
  service: SupabaseClient<any>,
  { userId, role }: { userId: string; role: RoleKey }
): Promise<SelfDeletionResult> {
  const estado = await selfDeletionStatus(service, userId, role);
  if (estado.block) return { ok: false, status: 409, message: estado.block.message };

  // El correo y el nombre se leen antes: la supresión los borra.
  const { data: perfil } = await service.from('profiles').select('full_name, email').eq('id', userId).maybeSingle();

  if (estado.balance <= 0) {
    const resultado = await anonymizeAccount(service, userId);
    if ('message' in resultado) {
      // Con saldo que entró en medio, sigue por la solicitud.
      if (resultado.code !== 'tiene_saldo') return { ok: false, status: resultado.status, message: resultado.message };
    } else {
      await afterDeletion(service, {
        buyerId: userId,
        origin: 'comprador',
        actorId: userId,
        name: perfil?.full_name ?? '',
        email: perfil?.email ?? null,
        refunded: 0,
      });
      return { ok: true, kind: 'deleted' };
    }
  }

  const { data: saldo } = await service.rpc('buyer_credit_balance', { p_buyer: userId });
  const balance = Number(saldo ?? 0);
  await createDeletionRequest(service, { buyerId: userId, origin: 'comprador', requestedBy: userId });
  await deactivateWhileRefunding(service, userId);

  await service.from('admin_user_actions').insert({
    actor_id: userId,
    target_user_id: userId,
    action: 'self_deletion_requested',
  });

  await createNotification({
    type: 'account_deletion_requested',
    title: 'Devolver saldo para eliminar una cuenta',
    message: `${perfil?.full_name || 'Un comprador'} pidió eliminar su cuenta y tiene ${formatCOP(balance)} a favor. Devuélvele el dinero y regístralo en Contabilidad → Devoluciones.`,
    entityType: 'account_deletion_request',
    createdBy: userId,
    recipientUserIds: await activeAccountingIds(service),
  });

  if (perfil?.email) {
    await sendEmail({
      to: perfil.email,
      subject: 'Recibimos tu solicitud para eliminar tu cuenta - MercaMesa',
      html: accountDeletionRequestedEmail(perfil.full_name ?? '', formatCOP(balance)),
    }).catch((e) => console.error('account-deletion: no salió la constancia', userId, e));
  }

  return { ok: true, kind: 'requested', balance };
}

/**
 * La cuenta queda inactiva mientras se le devuelve el saldo, con el mismo
 * mecanismo de Usuarios → Inactivar (`user_deactivations` + `is_active`), que ya
 * revisan el ingreso y `proxy.ts`. La inactivación la hace la misma persona.
 */
async function deactivateWhileRefunding(service: SupabaseClient<any>, userId: string): Promise<void> {
  const { error } = await service.from('user_deactivations').insert({
    user_id: userId,
    actor_id: userId,
    reason: SELF_DELETION_DEACTIVATION_REASON,
    period: 'forever',
    until: null,
  });
  if (error) throw new Error(`No se pudo inactivar la cuenta: ${error.message}`);

  const { error: perfilError } = await service.from('profiles').update({ is_active: false }).eq('id', userId);
  if (perfilError) throw new Error(`No se pudo inactivar la cuenta: ${perfilError.message}`);
}
