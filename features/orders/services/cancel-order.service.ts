export interface CancelOrderOutcome {
  /** Lo abonado al comprador como saldo a favor (0 si no estaba pagado). */
  refunded: number;
  /** El pedido entero quedó cancelado. */
  orderCancelled: boolean;
}

interface CancelOrderInput {
  /** `orders.id`. */
  orderId: string;
  /** Solo lo de un comercio. Sin él, el pedido entero. */
  storeOrderId?: string | null;
  reason: string;
}

async function post(url: string, body: Omit<CancelOrderInput, 'orderId'>): Promise<CancelOrderOutcome> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'No se pudo cancelar el pedido.');
  return json.data as CancelOrderOutcome;
}

/** El comprador cancela su pedido, o lo de un comercio. */
export function cancelMyOrder({ orderId, ...body }: CancelOrderInput): Promise<CancelOrderOutcome> {
  return post(`/api/orders/${orderId}/cancel`, body);
}

/** MercaMesa (admin o superadmin) cancela un pedido, o lo de un comercio. */
export function cancelOrderAsAdmin({ orderId, ...body }: CancelOrderInput): Promise<CancelOrderOutcome> {
  return post(`/api/admin/orders/${orderId}/cancel`, body);
}
