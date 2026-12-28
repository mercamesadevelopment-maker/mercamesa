/**
 * Reglas puras de las listas de compras: sin red ni base.
 *
 * Un renglón es un producto de una tienda (`store_products`) con su cantidad,
 * igual que la canasta. Las comparten el servidor y la interfaz.
 */
import { maxQtyFor } from '@/lib/offers/offer-limit';

export const LIST_NAME_MAX = 80;
export const LIST_QTY_MAX = 9999;

/** El mensaje de error, o `null` si sirve. */
export function validateListName(name: unknown): string | null {
  if (typeof name !== 'string' || name.trim().length === 0) return 'Ponle un nombre a la lista.';
  if (name.trim().length > LIST_NAME_MAX) return `El nombre no puede pasar de ${LIST_NAME_MAX} caracteres.`;
  return null;
}

/** El mensaje de error, o `null` si sirve. Admite decimales (kilos). */
export function validateQuantity(qty: unknown): string | null {
  const n = Number(qty);
  if (typeof qty === 'boolean' || qty === null || qty === '' || !Number.isFinite(n) || n <= 0) {
    return 'La cantidad tiene que ser mayor que cero.';
  }
  if (n > LIST_QTY_MAX) return `La cantidad no puede pasar de ${LIST_QTY_MAX}.`;
  return null;
}

/** Tres decimales, como `numeric(12,3)`, sin arrastrar errores de coma flotante. */
export function roundQty(qty: number): number {
  return Math.round(qty * 1000) / 1000;
}

/** Agregar un producto que ya está en la lista suma la cantidad, hasta el tope. */
export function mergeItem(existing: number | null | undefined, added: number): number {
  return Math.min(roundQty(Number(existing ?? 0) + added), LIST_QTY_MAX);
}

/** Lo que hace falta de un renglón de pedido para pasarlo a una lista. */
export interface OrderItemLike {
  store_product_id: string;
  quantity: number | string;
}

/** Un renglón por producto: si el pedido lo traía dos veces, se suman. */
export function itemsFromOrder(items: OrderItemLike[]): { storeProductId: string; quantity: number }[] {
  const porProducto = new Map<string, number>();
  for (const item of items) {
    const qty = Number(item.quantity);
    if (!item.store_product_id || !Number.isFinite(qty) || qty <= 0) continue;
    porProducto.set(item.store_product_id, mergeItem(porProducto.get(item.store_product_id), qty));
  }
  return [...porProducto].map(([storeProductId, quantity]) => ({ storeProductId, quantity }));
}

/** El nombre por defecto de una lista que sale de un pedido. */
export function listNameFromOrder(orderCode: string): string {
  return `Pedido ${orderCode}`.slice(0, LIST_NAME_MAX);
}

/** Un renglón listo para decidir si entra a la canasta. */
export interface PlannableItem {
  storeProductId: string;
  name: string;
  quantity: number;
  /** `false` si la vitrina ya no lo muestra: despublicado, sin precio o de otro grupo. */
  available: boolean;
  stock: number;
  storeId: string;
  pickupGroup: string | null;
  /** El máximo por pedido de la oferta que se le aplica a este comprador. */
  offerMax: number | null;
  /** La cantidad mínima por pedido del producto (`minQtyOf`). Ausente o 1: sin mínimo. */
  minQty?: number;
}

export type SkipReason = 'no_disponible' | 'sin_stock' | 'bajo_minimo' | 'otro_punto' | 'tope_tiendas';

const SKIP_REASON_LABELS: Record<Exclude<SkipReason, 'tope_tiendas'>, string> = {
  no_disponible: 'ya no está disponible',
  sin_stock: 'sin existencias',
  bajo_minimo: 'no hay existencias para su cantidad mínima',
  otro_punto: 'es de otra plaza',
};

/** Por qué no entró un renglón. El tope de comercios es el de Parametrización. */
export function skipReasonLabel(reason: SkipReason, maxStores: number): string {
  return reason === 'tope_tiendas' ? `pasa de ${maxStores} comercios` : SKIP_REASON_LABELS[reason];
}

export interface CartPlan<T extends PlannableItem = PlannableItem> {
  /** Lo que entra, con la cantidad ya ajustada a las existencias y al máximo de la oferta. */
  add: { item: T; qty: number }[];
  skip: { item: T; reason: SkipReason }[];
  /** El máximo de comercios con que se armó, para decirlo en el resumen. */
  maxStores: number;
}

/**
 * Qué renglones de la lista entran a la canasta.
 *
 * Mismas reglas que agregar uno por uno (`useCart().addToCart`): un pedido sale
 * desde un solo punto de recogida y lleva a lo sumo `maxStores` comercios
 * (Parametrización → Reglas del pedido). El punto es el de la canasta; si está vacía, el del primer renglón
 * que se puede agregar.
 *
 * @param cartStores Las tiendas que ya hay en la canasta.
 * @param cartPickupGroup El punto de recogida de la canasta, o `null` si está vacía.
 * @param maxStores Cuántos comercios caben en un pedido (`loadMaxStoresPerOrder`).
 */
export function planCartFromList<T extends PlannableItem>(
  items: T[],
  cartStores: string[],
  cartPickupGroup: string | null,
  maxStores: number
): CartPlan<T> {
  const plan: CartPlan<T> = { add: [], skip: [], maxStores };
  const tiendas = new Set(cartStores.map(String));
  let punto = cartStores.length > 0 ? cartPickupGroup : null;
  const canastaVacia = cartStores.length === 0;

  for (const item of items) {
    if (!item.available) {
      plan.skip.push({ item, reason: 'no_disponible' });
      continue;
    }

    const tope = maxQtyFor(item.stock, item.offerMax);
    if (tope <= 0) {
      plan.skip.push({ item, reason: 'sin_stock' });
      continue;
    }
    const minimo = Math.max(1, item.minQty ?? 1);
    if (tope < minimo) {
      plan.skip.push({ item, reason: 'bajo_minimo' });
      continue;
    }

    // Ante la duda no se mezcla: un punto desconocido no coincide con nada,
    // como en `sharePickupPoint`.
    if (punto === null && canastaVacia && plan.add.length === 0) {
      punto = item.pickupGroup;
    }
    if (!item.pickupGroup || item.pickupGroup !== punto) {
      plan.skip.push({ item, reason: 'otro_punto' });
      continue;
    }

    const storeId = String(item.storeId);
    if (!tiendas.has(storeId) && tiendas.size >= maxStores) {
      plan.skip.push({ item, reason: 'tope_tiendas' });
      continue;
    }
    tiendas.add(storeId);

    // Nunca por debajo de su cantidad mínima («se vende desde 20 kg»).
    plan.add.push({ item, qty: Math.max(minimo, Math.min(item.quantity, tope)) });
  }

  return plan;
}

/** «Se agregaron 3. No entraron 2: Tomate (sin existencias), Queso (es de otra plaza).» */
export function cartPlanSummary(plan: CartPlan): string {
  const agregados = plan.add.length;
  const partes: string[] = [];
  if (agregados > 0) partes.push(agregados === 1 ? 'Se agregó 1 producto.' : `Se agregaron ${agregados} productos.`);
  else partes.push('No se agregó ningún producto.');

  if (plan.skip.length > 0) {
    const detalle = plan.skip.map(({ item, reason }) => `${item.name} (${skipReasonLabel(reason, plan.maxStores)})`).join(', ');
    partes.push(`No entraron ${plan.skip.length}: ${detalle}.`);
  }

  const recortados = plan.add.filter(({ item, qty }) => qty < item.quantity);
  if (recortados.length > 0) {
    partes.push(
      `Con menos cantidad de la pedida, por existencias o por el máximo de la oferta: ${recortados
        .map(({ item }) => item.name)
        .join(', ')}.`
    );
  }
  const subidos = plan.add.filter(({ item, qty }) => qty > item.quantity);
  if (subidos.length > 0) {
    partes.push(`Subieron a su cantidad mínima: ${subidos.map(({ item }) => item.name).join(', ')}.`);
  }
  return partes.join(' ');
}

/** Solo el primer nombre del dueño, para la lista compartida. Nunca el correo. */
export function ownerFirstName(fullName: string | null | undefined): string | null {
  const primero = (fullName ?? '').trim().split(/\s+/)[0];
  return primero ? primero : null;
}
