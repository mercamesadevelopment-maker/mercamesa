export interface CancelItemOutcome {
  /** Lo abonado al comprador como saldo a favor. */
  refunded: number;
  /** Era lo último de la parte: se canceló la parte entera. */
  partCancelled: boolean;
  /** No quedó nada del pedido: se canceló completo. */
  orderCancelled: boolean;
}

/**
 * El comercio no tiene un producto del pedido (o no todo lo pedido). Va por el
 * servidor: además de cancelar hay que devolverle la plata al comprador.
 */
export async function cancelOrderItem(
  storeOrderId: string,
  input: { orderItemId: string; quantity: number; reason: string }
): Promise<CancelItemOutcome> {
  const res = await fetch(`/api/store-orders/${storeOrderId}/cancel-item`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'No se pudo cancelar este producto.');

  return json.data as CancelItemOutcome;
}
