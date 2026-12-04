import { formatCOP, formatQuantity } from '@/lib/utils/format';
import { normalizeText } from '@/lib/utils/text';

/**
 * El pedido mínimo, en precio y en peso, comercio por comercio.
 *
 * Cada comercio puede tener el suyo (`stores.min_order_price` y
 * `min_order_weight_kg`); el que no lo tiene toma el de MercaMesa
 * (Parametrización → Pedido mínimo). En un pedido de varios comercios cada parte
 * alcanza el mínimo de su comercio: si a una le falta, no se puede pedir.
 *
 * Lo usan la canasta, como aviso, y la creación del pedido, que es la que decide.
 * Sin base.
 */

/** Kilos por unidad. Solo cuentan los productos que se venden por peso. */
const KG_BY_UNIT: Record<string, number> = { kg: 1, lb: 0.5 };

/**
 * Los kilos de un renglón. Solo kg y lb: muchos productos en «g» son en realidad
 * paquetes (un aderezo a $47.500 «el gramo»), y una unidad o un paquete no
 * tienen un peso que se pueda saber.
 */
export function itemWeightKg(quantity: number, unitAbbreviation: string | null | undefined): number {
  const factor = KG_BY_UNIT[normalizeText(unitAbbreviation).trim()] ?? 0;
  return factor * (Number(quantity) || 0);
}

/** Lo que un comercio pide como mínimo. `null` en un campo: no pide eso. */
export interface StoreMinimum {
  price: number | null;
  weightKg: number | null;
}

/** El mínimo de MercaMesa, para los comercios sin uno propio. */
export type GlobalMinimum = StoreMinimum;

export interface EffectiveMinimum extends StoreMinimum {
  /** De dónde sale cada valor: del comercio o de MercaMesa. */
  priceSource: 'comercio' | 'mercamesa';
  weightSource: 'comercio' | 'mercamesa';
}

function positivo(n: number | null | undefined): number | null {
  if (n === null || n === undefined) return null;
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * El mínimo que se le exige a un comercio. Cada campo cae por separado al de
 * MercaMesa: un comercio puede fijar solo el precio y tomar el peso global.
 * Un 0 propio es «sin mínimo», no «usa el de MercaMesa».
 */
export function effectiveMinimum(
  store: { min_order_price?: number | string | null; min_order_weight_kg?: number | string | null },
  global: GlobalMinimum
): EffectiveMinimum {
  const propioPrecio = store.min_order_price;
  const propioPeso = store.min_order_weight_kg;
  const tienePrecio = propioPrecio !== null && propioPrecio !== undefined && propioPrecio !== '';
  const tienePeso = propioPeso !== null && propioPeso !== undefined && propioPeso !== '';
  return {
    price: tienePrecio ? positivo(Number(propioPrecio)) : positivo(global.price),
    weightKg: tienePeso ? positivo(Number(propioPeso)) : positivo(global.weightKg),
    priceSource: tienePrecio ? 'comercio' : 'mercamesa',
    weightSource: tienePeso ? 'comercio' : 'mercamesa',
  };
}

/** La parte de un pedido (o de la canasta) que le toca a un comercio. */
export interface MinimumPart {
  storeId: string;
  storeName: string;
  subtotal: number;
  weightKg: number;
}

/** Lo que le falta a un comercio. Un faltante en 0 es que eso sí se cumple. */
export interface MinimumShortfall {
  storeId: string;
  storeName: string;
  minPrice: number | null;
  minWeightKg: number | null;
  missingPrice: number;
  missingWeightKg: number;
}

/** Margen para no exigir 0,0000001 kg por redondeo de decimales. */
const EPS = 1e-6;

/**
 * A qué comercios les falta para su mínimo. Tiene que cumplir los dos: el valor
 * y el peso. Un comercio sin mínimo conocido no exige nada.
 */
export function minimumShortfalls(
  parts: MinimumPart[],
  minimums: Map<string, StoreMinimum>
): MinimumShortfall[] {
  const out: MinimumShortfall[] = [];
  for (const parte of parts) {
    const min = minimums.get(parte.storeId);
    if (!min) continue;
    const missingPrice = min.price !== null && parte.subtotal + EPS < min.price ? Math.ceil(min.price - parte.subtotal) : 0;
    const missingWeightKg =
      min.weightKg !== null && parte.weightKg + EPS < min.weightKg
        ? Math.ceil((min.weightKg - parte.weightKg) * 100) / 100
        : 0;
    if (missingPrice > 0 || missingWeightKg > 0) {
      out.push({
        storeId: parte.storeId,
        storeName: parte.storeName,
        minPrice: min.price,
        minWeightKg: min.weightKg,
        missingPrice,
        missingWeightKg,
      });
    }
  }
  return out;
}

/** «$5.000 y 1,5 kg», o solo uno de los dos. */
export function missingLabel(s: Pick<MinimumShortfall, 'missingPrice' | 'missingWeightKg'>): string {
  const partes: string[] = [];
  if (s.missingPrice > 0) partes.push(formatCOP(s.missingPrice));
  if (s.missingWeightKg > 0) partes.push(`${formatQuantity(s.missingWeightKg)} kg`);
  return partes.join(' y ');
}

/** «$30.000 · 2 kg»: el mínimo de un comercio, para mostrarlo. Vacío si no pide nada. */
export function minimumLabel(min: StoreMinimum | null | undefined): string {
  if (!min) return '';
  const partes: string[] = [];
  if (min.price !== null) partes.push(formatCOP(min.price));
  if (min.weightKg !== null) partes.push(`${formatQuantity(min.weightKg)} kg`);
  return partes.join(' · ');
}

/** El mensaje para el comprador: a qué comercio le falta y cuánto. */
export function minimumMessage(shortfalls: MinimumShortfall[]): string {
  return shortfalls
    .map((s) => `A ${s.storeName} le faltan ${missingLabel(s)} para su pedido mínimo (${minimumLabel({ price: s.minPrice, weightKg: s.minWeightKg })}).`)
    .join(' ');
}

/**
 * Lee el mínimo que escribe el admin o el comerciante. Vacío es `null` (usa el de
 * MercaMesa). Devuelve `{ error }` si no es un número válido.
 */
export function parseMinimumInput(
  raw: unknown,
  label: string
): { value: number | null } | { error: string } {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return { value: null };
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return { error: `${label} debe ser un número mayor o igual a cero.` };
  return { value: n };
}

/**
 * Los campos del pedido mínimo que trae una edición del comercio, listos para
 * `stores`. Solo los que llegaron; vacío los deja en `null` (usa el de MercaMesa).
 */
export function storeMinimumFieldsFrom(
  body: Record<string, unknown>
): { value: { min_order_price?: number | null; min_order_weight_kg?: number | null } } | { error: string } {
  const value: { min_order_price?: number | null; min_order_weight_kg?: number | null } = {};
  if (body.min_order_price !== undefined) {
    const r = parseMinimumInput(body.min_order_price, 'El pedido mínimo');
    if ('error' in r) return r;
    value.min_order_price = r.value;
  }
  if (body.min_order_weight_kg !== undefined) {
    const r = parseMinimumInput(body.min_order_weight_kg, 'El peso mínimo');
    if ('error' in r) return r;
    value.min_order_weight_kg = r.value;
  }
  return { value };
}
