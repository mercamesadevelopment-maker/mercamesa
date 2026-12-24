import { formatCOP } from '@/lib/utils/format';

/**
 * Lo puro de marcar órdenes de una dispersión como pagadas: qué pidió la
 * pantalla, qué dice el aviso al comercio y cuándo ya no se regenera el archivo.
 */

export type MarkPaidInput = { all: true } | { itemIds: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `{ all: true }` o `{ itemIds: [...] }` con al menos un id válido. */
export function parseMarkPaidInput(body: unknown): MarkPaidInput | { error: string } {
  const b = (body ?? {}) as { all?: unknown; itemIds?: unknown };
  if (b.all === true) return { all: true };
  if (!Array.isArray(b.itemIds) || b.itemIds.length === 0) {
    return { error: 'Elige al menos un pedido para marcar como pagado.' };
  }
  if (b.itemIds.length > 1000 || !b.itemIds.every((id) => typeof id === 'string' && UUID.test(id))) {
    return { error: 'La lista de pedidos no es válida.' };
  }
  return { itemIds: [...new Set(b.itemIds as string[])] };
}

/** El aviso de la campana al equipo del comercio. */
export function paidNotificationMessage(consecutive: number | null, orders: number, amount: number): string {
  const cuantas = orders === 1 ? '1 pedido' : `${orders} pedidos`;
  const liquidacion = consecutive != null ? ` de la dispersión #${consecutive}` : '';
  return `Te pagamos ${formatCOP(amount)} por ${cuantas}${liquidacion}.`;
}

/** El aviso de la campana cuando llegó el pago de prueba. */
export function testPaidNotificationMessage(amount: number): string {
  return `Recibiste el pago de prueba de ${formatCOP(amount)}: tu cuenta quedó validada para recibir los pagos de tus pedidos.`;
}

/**
 * Si alguien ya marcó una línea como pagada, el archivo no se regenera: el banco
 * ya pagó y regenerar pagaría dos veces. Las líneas que quedaron pagadas al
 * crear esta marca (`paid_batch` vacío) no cuentan: nadie confirmó nada.
 */
export function blocksRegeneration(items: { paid_batch: string | null }[]): boolean {
  return items.some((i) => i.paid_batch != null);
}
