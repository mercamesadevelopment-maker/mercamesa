import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_STORES_PER_ORDER } from '@/lib/offers/offer-limit';
import { loadOrderMinimums } from '@/lib/pricing/settings';
import { carrierOf, receiverOf } from './consolidation';
import { normalizeText } from '@/lib/utils/text';
import { effectiveMinimum, type GlobalMinimum } from './minimum-order';

/**
 * Las reglas para armar un pedido, dichas para el chat de Meteor
 * (`reglas_de_compra`). Las mismas que aplica el servidor al crear el pedido
 * (`buildOrderDraft`): esto solo las cuenta, no las decide.
 */

export interface MarketplaceRow {
  name: string;
  slug: string;
  runner_enabled: boolean;
  logistics_enabled: boolean;
}

export interface MarketplaceRules {
  name: string;
  /** Si en la plaza un pedido puede juntar varias tiendas. Hoy todas pueden. */
  multiStore: boolean;
  /** Quién lleva cada parte a la bahía y quién la recibe, para contarlo. */
  howItLeaves: string;
}

/** Cómo sale un pedido de varias tiendas en esa plaza. Sin base. */
export function marketplaceRules(m: MarketplaceRow): MarketplaceRules {
  const cfg = { runnerRequired: m.runner_enabled, logisticsRequired: m.logistics_enabled };
  const lleva =
    carrierOf(cfg) === 'runner'
      ? 'un patinador de la plaza recoge cada parte en su comercio y la lleva'
      : 'cada comercio lleva su parte';
  const recibe =
    receiverOf(cfg) === 'logistics'
      ? 'a la bahía de la plaza, donde la recibe logística; cuando están todas, sale un solo domicilio'
      : 'a la bahía de la plaza, de donde sale un solo domicilio con todo';
  return { name: m.name, multiStore: true, howItLeaves: `En un pedido de varios comercios, ${lleva} ${recibe}.` };
}

export interface PurchaseRules {
  minimumOrder: number | null;
  /** El peso mínimo de MercaMesa (kg), o `null`. */
  minimumWeightKg: number | null;
  /** Cómo se cumple el mínimo: comercio por comercio, en precio y en peso. */
  minimumRule: string;
  maxStoresPerOrder: number;
  sameMarketplaceOnly: string;
  offers: string;
  marketplaces: MarketplaceRules[];
}

export const MINIMUM_RULE =
  'El pedido mínimo se cumple comercio por comercio: la parte de cada comercio tiene que alcanzar su mínimo de valor y de peso (el peso cuenta solo los productos por kg o lb). Cada comercio puede tener el suyo; el que no lo tiene usa el de MercaMesa (`minimo_de_compra` y `peso_minimo_kg`). Si a un comercio le falta, `crear_orden` responde `DATOS_INVALIDOS` diciendo a qué comercio y cuánto le falta.';

export function purchaseRules(
  minimumOrder: number | null,
  marketplaces: MarketplaceRow[],
  minimumWeightKg: number | null = null
): PurchaseRules {
  return {
    minimumOrder,
    minimumWeightKg,
    minimumRule: MINIMUM_RULE,
    maxStoresPerOrder: MAX_STORES_PER_ORDER,
    sameMarketplaceOnly:
      'Un pedido sale en un solo domicilio: solo junta comercios de la misma plaza que despachan desde ella. Un comercio con dirección propia va en un pedido aparte.',
    offers:
      'Algunas ofertas tienen un máximo por pedido (`maximo_por_pedido` en buscar_productos y detalle_producto). Más allá de ese máximo, el producto no entra al pedido.',
    marketplaces: marketplaces.map(marketplaceRules),
  };
}

/** Las reglas vigentes, de todas las plazas activas o de la que se nombre. */
export async function loadPurchaseRules(
  service: SupabaseClient<any>,
  plaza?: string | null
): Promise<PurchaseRules> {
  const [minimo, { data, error }] = await Promise.all([
    loadOrderMinimums(service),
    service.from('marketplaces').select('name, slug, runner_enabled, logistics_enabled').eq('is_active', true).order('name'),
  ]);
  if (error) throw new Error(`No se pudieron leer las plazas: ${error.message}`);

  const buscada = plaza ? normalizeText(plaza) : '';
  const plazas = ((data ?? []) as MarketplaceRow[]).filter(
    (m) => !buscada || normalizeText(m.name).includes(buscada) || m.slug === buscada
  );
  return purchaseRules(minimo.price, plazas, minimo.weightKg);
}

/** Lo mínimo de un comercio, tal como lo lee el chat. */
export interface StoreMinimumView {
  storeId: string;
  storeName: string;
  minPrice: number | null;
  minWeightKg: number | null;
  /** De dónde sale cada valor: del comercio o de MercaMesa. */
  priceSource: 'comercio' | 'mercamesa';
  weightSource: 'comercio' | 'mercamesa';
}

export interface StoreMinimumRow {
  id: string;
  name: string;
  min_order_price: number | string | null;
  min_order_weight_kg: number | string | null;
}

/** El mínimo efectivo de cada comercio, en el orden en que se pidieron. Sin base. */
export function storeMinimumViews(rows: StoreMinimumRow[], global: GlobalMinimum, order: string[] = []): StoreMinimumView[] {
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...rows]
    .sort((a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity))
    .map((row) => {
      const m = effectiveMinimum(row, global);
      return {
        storeId: row.id,
        storeName: row.name,
        minPrice: m.price,
        minWeightKg: m.weightKg,
        priceSource: m.priceSource,
        weightSource: m.weightSource,
      };
    });
}

/** El mínimo de los comercios activos que se nombren. Uno inactivo o que no existe no sale. */
export async function loadStoreMinimumViews(service: SupabaseClient<any>, storeIds: string[]): Promise<StoreMinimumView[]> {
  const ids = [...new Set(storeIds.filter(Boolean))];
  if (ids.length === 0) return [];
  const [global, { data, error }] = await Promise.all([
    loadOrderMinimums(service),
    service.from('stores').select('id, name, min_order_price, min_order_weight_kg').in('id', ids).eq('is_active', true),
  ]);
  if (error) throw new Error(`No se pudo leer el pedido mínimo de los comercios: ${error.message}`);
  return storeMinimumViews((data ?? []) as StoreMinimumRow[], global, ids);
}
