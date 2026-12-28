import type { RoleKey } from '@/lib/auth/roles';
import { formatCOP } from '@/lib/utils/format';

/**
 * Las reglas de eliminar la cuenta, sin base de datos.
 *
 * Solo el comprador la elimina desde Mi Cuenta. Un comerciante que se va deja su
 * comercio sin quién lo atienda, y logística, patinadores y administradores son
 * cuentas que da MercaMesa: esos siguen por PQRS o por el superadmin.
 */

/** Un pedido en estos estados ya terminó su ciclo. */
export const ESTADOS_TERMINADOS = ['delivered', 'cancelled', 'returned'];

/** Los pedidos que todavía necesitan el nombre y el teléfono del comprador para entregarse. */
export function pendingOrderCount(orders: { status: string | null; payment_status: string | null }[]): number {
  return orders.filter((o) => !ESTADOS_TERMINADOS.includes(o.status ?? '') || o.payment_status === 'processing')
    .length;
}

export function canSelfDelete(role: RoleKey): boolean {
  return role === 'retail' || role === 'wholesale';
}

export type SelfDeletionBlock = { code: 'no_es_comprador' | 'pedidos_en_curso' | 'solicitud_abierta'; message: string };

/** Lo que impide eliminar la cuenta ahora, dicho para la persona, o `null` si puede. */
export function selfDeletionBlock(input: {
  role: RoleKey;
  pendingOrders: number;
  hasOpenRequest: boolean;
}): SelfDeletionBlock | null {
  if (!canSelfDelete(input.role)) {
    return {
      code: 'no_es_comprador',
      message: 'Para eliminar una cuenta de comercio o del equipo de MercaMesa, escríbenos por PQRS.',
    };
  }
  if (input.hasOpenRequest) {
    return {
      code: 'solicitud_abierta',
      message: 'Ya pediste eliminar tu cuenta. Te avisaremos por correo cuando te devolvamos tu saldo.',
    };
  }
  if (input.pendingOrders > 0) {
    return {
      code: 'pedidos_en_curso',
      message:
        input.pendingOrders === 1
          ? 'Tienes un pedido sin terminar. Podrás eliminar tu cuenta cuando se entregue o se cancele.'
          : `Tienes ${input.pendingOrders} pedidos sin terminar. Podrás eliminar tu cuenta cuando se entreguen o se cancelen.`,
    };
  }
  return null;
}

/** El motivo que queda en la inactivación mientras se le devuelve el saldo. */
export const SELF_DELETION_DEACTIVATION_REASON =
  'Pidió eliminar su cuenta: queda inactiva mientras se le devuelve el saldo a favor.';

/** Lo que ve al intentar entrar mientras tanto. */
export const MENSAJE_ELIMINACION_EN_CURSO =
  'Tu cuenta está en proceso de eliminación: te devolveremos tu saldo a favor y te avisaremos por correo. ' +
  'Si cambiaste de opinión, escríbenos a soporte@mercamesa.com.';

/**
 * Una cuenta con saldo a favor no se suprime: el saldo es dinero del comprador y se
 * perdería. Antes se le devuelve y se registra (`registrar_devolucion_de_saldo`).
 * Vale para todos los caminos: el comprador, el superadmin y el cierre por inactividad.
 */
export function creditBlock(balance: number): { message: string } | null {
  if (!(balance > 0)) return null;
  return {
    message: `Tiene ${formatCOP(balance)} de saldo a favor. Antes de suprimir sus datos hay que devolverle ese dinero y registrar la devolución.`,
  };
}
