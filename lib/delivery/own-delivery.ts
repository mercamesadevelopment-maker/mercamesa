/**
 * Comercios con domiciliario propio: reglas puras, sin red ni base.
 *
 * Un comercio con domiciliario propio entrega él mismo: MercaMesa no pide Pibox
 * ni le da acceso al domiciliario. Fija el valor del domicilio y decide quién lo
 * cobra:
 * - `mercamesa`: va en el total que paga el comprador y se le dispersa completo
 *   en la liquidación, sin comisión;
 * - `outside`: el comprador se lo paga al recibir; no entra al total.
 *
 * Su pedido nunca se junta con otros comercios (`pickup_group = propio:<id>`) y
 * solo entrega en su ciudad.
 */
import { normalizeText } from '@/lib/utils/text';
import { formatCOP } from '@/lib/utils/format';

export type DeliveryMode = 'pibox' | 'store';
export type StoreDeliveryCollection = 'mercamesa' | 'outside';

export const OWN_DELIVERY_FEE_MAX = 200_000;

/** El domicilio del comercio en un pedido, o en la cotización. */
export interface StoreDelivery {
  fee: number;
  collection: StoreDeliveryCollection;
}

/** Lo que hace falta del comercio. */
export interface OwnDeliveryStore {
  own_delivery?: boolean | null;
  own_delivery_fee?: number | string | null;
  own_delivery_collection?: string | null;
}

/** El domicilio del comercio, o `null` si entrega Pibox. */
export function storeDeliveryOf(store: OwnDeliveryStore | null | undefined): StoreDelivery | null {
  if (!store?.own_delivery) return null;
  return {
    fee: Math.max(0, Math.round(Number(store.own_delivery_fee ?? 0)) || 0),
    collection: store.own_delivery_collection === 'mercamesa' ? 'mercamesa' : 'outside',
  };
}

/**
 * Cuánto suma al total que paga el comprador (`inTotal`) y cuánto le paga al
 * comercio al recibir (`payOnDelivery`).
 */
export function ownDeliveryCharge(delivery: StoreDelivery | null): { inTotal: number; payOnDelivery: number } {
  if (!delivery) return { inTotal: 0, payOnDelivery: 0 };
  return delivery.collection === 'mercamesa'
    ? { inTotal: delivery.fee, payOnDelivery: 0 }
    : { inTotal: 0, payOnDelivery: delivery.fee };
}

/** Lo que el comercio recibe en la liquidación por el domicilio. */
export function payoutDeliveryAmount(order: {
  delivery_mode?: string | null;
  store_delivery_fee?: number | string | null;
  store_delivery_collection?: string | null;
}): number {
  if (order.delivery_mode !== 'store' || order.store_delivery_collection !== 'mercamesa') return 0;
  return Math.max(0, Number(order.store_delivery_fee ?? 0) || 0);
}

/** La configuración que manda el formulario, o el mensaje de error. */
export function validateOwnDelivery(input: {
  own_delivery?: unknown;
  own_delivery_fee?: unknown;
  own_delivery_collection?: unknown;
}): { error: string } | { value: { own_delivery: boolean; own_delivery_fee: number; own_delivery_collection: StoreDeliveryCollection } } {
  const activo = input.own_delivery === true || input.own_delivery === 'true';
  const fee = input.own_delivery_fee === undefined || input.own_delivery_fee === '' ? 0 : Number(input.own_delivery_fee);
  if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(fee)) {
    return { error: 'El valor del domicilio tiene que ser un número entero de pesos, cero o más.' };
  }
  if (fee > OWN_DELIVERY_FEE_MAX) {
    return { error: `El valor del domicilio no puede pasar de ${formatCOP(OWN_DELIVERY_FEE_MAX)}.` };
  }
  const collection = input.own_delivery_collection ?? 'outside';
  if (collection !== 'mercamesa' && collection !== 'outside') {
    return { error: 'Elige quién cobra el domicilio.' };
  }
  return { value: { own_delivery: activo, own_delivery_fee: fee, own_delivery_collection: collection } };
}

/**
 * Los campos de domiciliario propio que vienen en el cuerpo de un formulario.
 * `null` si no vienen (el formulario no tocó la sección); llegan los tres juntos.
 */
export function ownDeliveryFieldsFrom(body: Record<string, unknown>): ReturnType<typeof validateOwnDelivery> | null {
  if (body.own_delivery === undefined) return null;
  return validateOwnDelivery({
    own_delivery: body.own_delivery,
    own_delivery_fee: body.own_delivery_fee,
    own_delivery_collection: body.own_delivery_collection,
  });
}

/** La ciudad donde entrega: la del comercio si tiene dirección propia; si no, la de su plaza. */
export function deliveryCityOf(store: {
  address?: string | null;
  city?: string | null;
  marketplaces?: { city?: string | null } | null;
}): string | null {
  const propia = (store.address ?? '').trim() && (store.city ?? '').trim();
  const ciudad = propia ? store.city : store.marketplaces?.city ?? store.city;
  return ciudad?.trim() ? ciudad.trim() : null;
}

/** Misma ciudad, sin importar tildes ni mayúsculas. Sin ciudad conocida, no. */
export function sameDeliveryCity(addressCity: string | null | undefined, storeCity: string | null | undefined): boolean {
  const a = normalizeText(addressCity ?? '').trim();
  const b = normalizeText(storeCity ?? '').trim();
  return a.length > 0 && a === b;
}

export const OWN_DELIVERY_LABEL = 'Domicilio del comercio';
export const PAY_ON_DELIVERY_LABEL = 'lo pagas al recibir';

export function outOfCoverageMessage(storeName: string, storeCity: string | null): string {
  return storeCity
    ? `${storeName} entrega con su propio domiciliario solo en ${storeCity}. Elige una dirección de esa ciudad.`
    : `${storeName} todavía no tiene configurada la ciudad donde entrega. Escríbenos y te ayudamos.`;
}

/** «$5.000», «Gratis». */
export function storeDeliveryFeeLabel(fee: number): string {
  return fee > 0 ? formatCOP(fee) : 'Gratis';
}
