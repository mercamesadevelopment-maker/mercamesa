/**
 * Reglas de la cancelación de una parte, o de una línea, que comparten el
 * formulario y el servidor. Va aparte de `cancel-store-part.ts` porque ese
 * archivo usa el cliente de servicio y no puede llegar al navegador.
 */

/** Largo mínimo del motivo: lo lee el comprador, así que tiene que decir algo. */
export const MIN_CANCEL_REASON = 10;

/** Estados desde los que el comercio todavía puede decir que no cumple. */
export const CANCELABLE_PART_STATUSES = ['confirmed', 'paid', 'packing', 'at_collection'] as const;

export function isCancelablePartStatus(status: string): boolean {
  return (CANCELABLE_PART_STATUSES as readonly string[]).includes(status);
}

/** Una línea del pedido con lo que ya se devolvió de ella (por cualquier camino). */
export interface LineQuantities {
  id: string;
  quantity: number;
  refunded: number;
}

/** Lo que queda de la línea por despachar. Nunca negativo. */
export function remainingQuantity(line: Pick<LineQuantities, 'quantity' | 'refunded'>): number {
  return Math.max(0, roundQty(line.quantity - line.refunded));
}

/** Las cantidades pueden ser kilos con decimales: se comparan a tres decimales. */
function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Por qué no se puede cancelar esa cantidad, o `null` si sí. */
export function cancelQuantityError(quantity: number, remaining: number): string | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return 'Indica cuánto no tienes de este producto.';
  if (remaining <= 0) return 'Este producto ya se canceló completo.';
  if (roundQty(quantity) > roundQty(remaining)) {
    return `Solo quedan ${remaining} por despachar de este producto: no puedes cancelar más.`;
  }
  return null;
}

/**
 * ¿Con esta cancelación ya no queda nada de la parte por despachar? Entonces no
 * se cancela una línea más sino la parte entera (o el pedido), que devuelve
 * también el domicilio si era lo último.
 */
export function cancelsWholePart(lines: LineQuantities[], orderItemId: string, quantity: number): boolean {
  return lines.every((l) => {
    const queda = remainingQuantity(l);
    return l.id === orderItemId ? roundQty(queda - quantity) <= 0 : queda <= 0;
  });
}

/**
 * Estados desde los que el comprador cancela una parte ya pagada: antes de que el
 * comercio empiece a empacar. Después, el comercio ya puso trabajo y producto.
 */
export const BUYER_CANCELABLE_PART_STATUSES = ['confirmed', 'paid'] as const;

/** «Por WhatsApp», en el historial: así se sabe que el cambio no salió del panel. */
export const POR_WHATSAPP = 'Por WhatsApp (Carolina)';

/** Quién cancela. Cambia el origen de la devolución, los textos y hasta dónde se puede. */
export type CancelActor = 'store' | 'buyer' | 'admin';

/** Lo que hace falta saber de una parte para decidir si se cancela. */
export interface CancelablePart {
  status: string;
  /** La recogió el patinador o el domiciliario, o la recibió la bahía. */
  leftStore: boolean;
}

/** Lo que hace falta saber del pedido. */
export interface CancelableOrder {
  paymentStatus: string | null | undefined;
  /** El pedido ya salió de la bahía. */
  bayReady: boolean;
  parts: CancelablePart[];
}

function isPaid(paymentStatus: string | null | undefined): boolean {
  return paymentStatus === 'approved' || paymentStatus === 'paid';
}

/**
 * ¿Se puede cancelar todavía un pedido sin pagar? Mientras no se haya pagado y
 * ninguna parte haya avanzado (un admin pudo haber movido alguna a mano).
 */
export function canCancelUnpaid(order: CancelableOrder): boolean {
  if (isPaid(order.paymentStatus)) return false;
  const vivas = order.parts.filter((p) => p.status !== 'cancelled');
  return vivas.length > 0 && vivas.every((p) => p.status === 'pending');
}

/**
 * ¿Puede el comprador devolver a la canasta un pedido sin pagar para cambiarlo
 * («Modificar pedido»)? Se cancela y sus productos vuelven a la canasta, así que
 * pide lo mismo que cancelarlo, y además que no haya un pago abierto en la
 * pasarela: si se aprobara después, pagaría un pedido que ya no existe. Un
 * intento ya rechazado no cuenta.
 */
export function canEditUnpaid(order: CancelableOrder, paymentInProcess: boolean): boolean {
  return !paymentInProcess && canCancelUnpaid(order);
}

/** ¿Puede quien cancela, cancelar esta parte de un pedido pagado? */
export function canCancelPaidPart(order: CancelableOrder, part: CancelablePart, by: CancelActor): boolean {
  if (!isPaid(order.paymentStatus) || order.bayReady || part.leftStore) return false;
  const estados: readonly string[] = by === 'buyer' ? BUYER_CANCELABLE_PART_STATUSES : CANCELABLE_PART_STATUSES;
  return estados.includes(part.status);
}

/**
 * ¿Puede quien cancela, cancelar el pedido entero? Sin pagar, con
 * `canCancelUnpaid`. Pagado, si cada parte que sigue en pie se puede cancelar.
 */
export function canCancelWholeOrder(order: CancelableOrder, by: CancelActor): boolean {
  if (!isPaid(order.paymentStatus)) return canCancelUnpaid(order);
  const vivas = order.parts.filter((p) => p.status !== 'cancelled' && p.status !== 'returned');
  return vivas.length > 0 && vivas.every((p) => canCancelPaidPart(order, p, by));
}

/** Origen de la devolución de una parte cancelada, según quién la canceló. */
export function cancelRefundOrigin(by: CancelActor): 'buyer_cancel' | 'store_cancel' {
  return by === 'buyer' ? 'buyer_cancel' : 'store_cancel';
}

/** Nota que queda en el historial de la parte. */
export function cancelHistoryNote(by: CancelActor, reason: string): string {
  const motivo = reason.trim();
  if (by === 'buyer') return motivo ? `El comprador canceló: ${motivo}` : 'El comprador canceló.';
  if (by === 'admin') return `MercaMesa canceló: ${motivo}`;
  return `El comercio no pudo cumplir su parte: ${motivo}`;
}

export interface CancelNoticeInput {
  by: CancelActor;
  storeName: string;
  orderCode: string;
  reason: string;
  /** Lo abonado como saldo, ya con formato. */
  amount: string;
  /** No queda ninguna parte en pie: se canceló el pedido entero. */
  wholeOrder: boolean;
}

export interface CancelNotice {
  title: string;
  message: string;
}

/** Aviso al comprador en la campana. */
export function buyerCancelNotice(i: CancelNoticeInput): CancelNotice {
  const motivo = i.reason.trim();
  if (i.by === 'buyer') {
    return {
      title: i.wholeOrder ? 'Cancelaste tu pedido' : `Cancelaste lo de ${i.storeName}`,
      message: i.wholeOrder
        ? `Cancelaste el pedido ${i.orderCode}. Te abonamos ${i.amount} como saldo a favor para tu próxima compra.`
        : `Cancelaste lo de ${i.storeName} en el pedido ${i.orderCode}; el resto sigue. Te abonamos ${i.amount} como saldo a favor.`,
    };
  }
  if (i.by === 'admin') {
    return {
      title: 'Tu pedido se canceló',
      message: i.wholeOrder
        ? `MercaMesa canceló el pedido ${i.orderCode}: ${motivo} Te abonamos ${i.amount} como saldo a favor.`
        : `MercaMesa canceló lo de ${i.storeName} en el pedido ${i.orderCode}: ${motivo} El resto sigue en camino y te abonamos ${i.amount} como saldo a favor.`,
    };
  }
  return {
    title: i.wholeOrder ? 'Tu pedido se canceló' : 'Un comercio no pudo cumplir tu pedido',
    message: i.wholeOrder
      ? `${i.storeName} no pudo cumplir el pedido ${i.orderCode}: ${motivo} Te abonamos ${i.amount} como saldo a favor.`
      : `${i.storeName} no pudo cumplir su parte del pedido ${i.orderCode}: ${motivo} El resto sigue en camino y te abonamos ${i.amount} como saldo a favor.`,
  };
}

/**
 * Aviso al equipo del comercio, o `null` si fue el comercio el que canceló (ya
 * lo sabe).
 */
export function storeCancelNotice(i: CancelNoticeInput): CancelNotice | null {
  if (i.by === 'store') return null;
  const motivo = i.reason.trim();
  return i.by === 'buyer'
    ? {
        title: 'El comprador canceló su pedido',
        message: `El comprador canceló el pedido ${i.orderCode}${motivo ? `: ${motivo}` : '.'} No hay que prepararlo.`,
      }
    : {
        title: 'MercaMesa canceló un pedido',
        message: `MercaMesa canceló el pedido ${i.orderCode}: ${motivo} No hay que prepararlo.`,
      };
}

/**
 * Qué se cancela cuando el comprador lo pide por el chat (`cancelar_pedido` del
 * MCP), con las mismas reglas de la app. `part` es la parte que nombró, o `null`
 * si nombró el pedido.
 *
 * - Sin pagar: siempre el pedido entero.
 * - Pagado, con una parte y quedan otras en pie: solo esa parte.
 * - Pagado, sin parte o con una sola en pie: el pedido entero.
 *
 * Desde «Empacando» en adelante, o si ya salió del comercio, no se puede.
 */
export type BuyerCancelPlan =
  | { ok: true; scope: 'order' | 'part'; paid: boolean }
  | { ok: false; reason: 'ya_cancelado' | 'en_preparacion'; message: string };

const isLive = (p: CancelablePart) => p.status !== 'cancelled' && p.status !== 'returned';

export function planBuyerCancel(order: CancelableOrder, part: CancelablePart | null): BuyerCancelPlan {
  const vivas = order.parts.filter(isLive);
  if (vivas.length === 0) return { ok: false, reason: 'ya_cancelado', message: 'Este pedido ya está cancelado.' };

  if (!isPaid(order.paymentStatus)) {
    return canCancelUnpaid(order)
      ? { ok: true, scope: 'order', paid: false }
      : { ok: false, reason: 'en_preparacion', message: 'Este pedido ya empezó a prepararse: ya no se puede cancelar.' };
  }

  if (part && !isLive(part)) {
    return { ok: false, reason: 'ya_cancelado', message: 'Esa parte del pedido ya está cancelada.' };
  }

  if (part && vivas.length > 1) {
    return canCancelPaidPart(order, part, 'buyer')
      ? { ok: true, scope: 'part', paid: true }
      : {
          ok: false,
          reason: 'en_preparacion',
          message: 'El comercio ya empezó a preparar esta parte: ya no se puede cancelar. Si hay un problema, se radica un caso.',
        };
  }

  if (canCancelWholeOrder(order, 'buyer')) return { ok: true, scope: 'order', paid: true };
  const algunaSe = vivas.length > 1 && vivas.some((p) => canCancelPaidPart(order, p, 'buyer'));
  return {
    ok: false,
    reason: 'en_preparacion',
    message: algunaSe
      ? 'Algún comercio ya empezó a preparar el pedido: ya no se puede cancelar completo. Se puede cancelar lo de los comercios que no han empezado, con el código de su parte.'
      : 'Los comercios ya empezaron a preparar el pedido: ya no se puede cancelar. Si hay un problema, se radica un caso.',
  };
}

/** Qué puede cancelar el comprador desde la tarjeta de una parte. */
export interface BuyerCancelOptions {
  /** Solo lo de este comercio (pedido pagado de varios comercios). */
  part: boolean;
  /** El pedido entero. */
  whole: boolean;
}

/**
 * Lo que la tarjeta ofrece. Sin pagar, solo el pedido entero: se paga todo
 * junto. Pagado y de un solo comercio, la parte es el pedido: se ofrece como
 * entero. Si ninguna de las dos aplica, no hay botón «Cancelar».
 */
export function buyerCancelOptions(order: CancelableOrder, part: CancelablePart | null): BuyerCancelOptions {
  if (!isPaid(order.paymentStatus)) return { part: false, whole: canCancelUnpaid(order) };
  const vivas = order.parts.filter((p) => p.status !== 'cancelled' && p.status !== 'returned');
  const whole = canCancelWholeOrder(order, 'buyer');
  const soloUna = vivas.length <= 1;
  return {
    part: !soloUna && !!part && canCancelPaidPart(order, part, 'buyer'),
    whole,
  };
}
