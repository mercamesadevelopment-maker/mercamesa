import type { SupabaseClient } from '@supabase/supabase-js';
import { loadOrderMinPrice } from '@/lib/pricing/settings';
import { loadMaxStoresPerOrder } from './store-limit-settings';
import { carrierOf, receiverOf } from './consolidation';
import { normalizeText } from '@/lib/utils/text';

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
  /** Cómo se cumple el mínimo: por producto y, sobre todo el pedido, el valor de MercaMesa. */
  minimumRule: string;
  maxStoresPerOrder: number;
  sameMarketplaceOnly: string;
  offers: string;
  marketplaces: MarketplaceRules[];
}

export const MINIMUM_RULE =
  'Cada producto puede tener una cantidad mínima por pedido, en su unidad (`cantidad_minima` en buscar_productos y detalle_producto; `null` es sin mínimo): un comercio mayorista vende, por ejemplo, desde 20 kg de cada producto. Un pedido sin productos de cantidad mínima tiene que llegar, completo, al valor mínimo de MercaMesa (`minimo_de_compra`); si trae alguno, basta con que cada producto llegue a su cantidad mínima. Si un producto no llega a su cantidad mínima o el pedido no llega al valor, `crear_orden` responde `DATOS_INVALIDOS` diciendo qué falta.';

export function purchaseRules(
  minimumOrder: number | null,
  maxStoresPerOrder: number,
  marketplaces: MarketplaceRow[]
): PurchaseRules {
  return {
    minimumOrder,
    minimumRule: MINIMUM_RULE,
    maxStoresPerOrder,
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
  const [minimo, maxStores, { data, error }] = await Promise.all([
    loadOrderMinPrice(service),
    loadMaxStoresPerOrder(service),
    service.from('marketplaces').select('name, slug, runner_enabled, logistics_enabled').eq('is_active', true).order('name'),
  ]);
  if (error) throw new Error(`No se pudieron leer las plazas: ${error.message}`);

  const buscada = plaza ? normalizeText(plaza) : '';
  const plazas = ((data ?? []) as MarketplaceRow[]).filter(
    (m) => !buscada || normalizeText(m.name).includes(buscada) || m.slug === buscada
  );
  return purchaseRules(minimo, maxStores, plazas);
}
