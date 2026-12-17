/**
 * Avance del estado de la parte de una tienda, el que hacen el tendero y el
 * admin con el botón del pedido.
 *
 * Es el mismo orden que muestra el panel (`next` en
 * `features/orders/utils/order-status.ts`): un paso a la vez, solo hacia
 * adelante. Regresar a un estado anterior va por `revert_store_order_status`, y
 * cancelar por `/api/store-orders/[id]/cancel`, que abona al comprador.
 *
 * Antes el navegador escribía el estado que quisiera en `store_orders`, sin
 * ninguna regla: se podía pasar de «pendiente» a «entregado», o revivir una
 * parte cancelada.
 */
export const NEXT_STATUS = {
  pending: 'confirmed',
  confirmed: 'packing',
  paid: 'packing',
  packing: 'at_collection',
  at_collection: 'dispatched',
  dispatched: 'delivered',
} as const;

export type AdvanceableStatus = keyof typeof NEXT_STATUS;

/**
 * Con domiciliario propio del comercio (`orders.delivery_mode = 'store'`) no hay
 * mensajero de Pibox que recoger: de «Preparando» pasa directo a «En camino».
 */
export const NEXT_STATUS_OWN_DELIVERY: Record<string, string> = {
  ...NEXT_STATUS,
  packing: 'dispatched',
};

export type DeliveryModeLike = 'pibox' | 'store' | string | null | undefined;

/** El siguiente estado de una parte, según quién entrega. */
export function nextStatusFor(current: string, mode: DeliveryModeLike = 'pibox'): string | undefined {
  const tabla: Record<string, string> = mode === 'store' ? NEXT_STATUS_OWN_DELIVERY : NEXT_STATUS;
  return tabla[current];
}

export type TransitionCheck =
  | { kind: 'advance' }
  /** Ya está en ese estado: no se vuelve a escribir (un doble clic, un reintento). */
  | { kind: 'same' }
  | { kind: 'invalid'; reason: string };

export function checkTransition(current: string, target: string, mode: DeliveryModeLike = 'pibox'): TransitionCheck {
  if (current === target) return { kind: 'same' };
  const next = nextStatusFor(current, mode);
  if (!next) return { kind: 'invalid', reason: 'Este pedido ya no cambia de estado.' };
  if (next !== target) {
    return { kind: 'invalid', reason: 'El pedido solo puede avanzar al siguiente paso.' };
  }
  return { kind: 'advance' };
}

/**
 * Con mensajero de Picap, «En camino» y «Entregado» los pone el aviso de Picap
 * (webhook y sincronización: `lib/pibox/status-map.ts`), no el comercio.
 *
 * En MM-2026-001111 (17 de diciembre de 2026) el mensajero recogió a las 8:57 y
 * los dos comercios marcaron «Entregado» a las 9:00 y 9:07, con el mensajero en
 * camino: el comprador dejó de ver su código de entrega, el que pide el mensajero
 * para cerrar el domicilio.
 */
export const COURIER_OWNED_STATUSES = ['dispatched', 'delivered'] as const;

export const COURIER_OWNS_STATUS_MESSAGE =
  'Este domicilio lo lleva Picap: el pedido pasa solo a «En camino» y a «Entregado» con los avisos del mensajero. ' +
  'El comprador necesita el pedido abierto para ver su código de entrega.';

/**
 * Si ese paso es de Picap y quien lo intenta no puede darlo.
 *
 * - Sin reserva vigente no se bloquea: Picap apagado, no se pudo pedir el mensajero
 *   o la reserva se cerró sin conductor. Ahí no hay código que esconder.
 * - Con domiciliario propio del comercio (`mode = 'store'`) el comercio marca todo.
 * - El admin puede destrabar un pedido cuando Picap falla.
 */
export function courierOwnsStep(input: {
  target: string;
  mode: DeliveryModeLike;
  hasActiveCourier: boolean;
  isAdmin: boolean;
}): boolean {
  if (input.isAdmin || input.mode === 'store' || !input.hasActiveCourier) return false;
  return (COURIER_OWNED_STATUSES as readonly string[]).includes(input.target);
}
