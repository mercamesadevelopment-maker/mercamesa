import type { SupabaseClient } from '@supabase/supabase-js';
import type { PricingSettings } from './compute-order-pricing';

/**
 * Tarifas vigentes más los códigos de Siigo de los dos conceptos de la factura:
 * «Productos de terceros» (lo del tendero) y «Domicilio» (todo lo de MercaMesa).
 */
export interface PricingConfig extends PricingSettings {
  id: string;
  siigoDeliveryProductCode: string;
  siigoThirdPartyProductCode: string | null;
  /** El de la antigua línea «Servicio MercaMesa». Solo para notas crédito de facturas viejas. */
  siigoPlatformProductCode: string | null;
}

/**
 * Error de configuración: no hay tarifas cargadas. Se distingue de un fallo de
 * base para que las rutas puedan responder algo entendible en vez de un error
 * crudo de PostgREST.
 */
export class PricingConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PricingConfigError';
  }
}

/**
 * Lee la tarifa vigente: la fila más reciente de `pricing_settings_history`.
 * Mismo patrón que el precio mínimo de orden en app/api/orders/route.ts.
 */
export async function loadPricingSettings(
  supabase: SupabaseClient<any>
): Promise<PricingConfig> {
  const { data, error } = await supabase
    .from('pricing_settings_history')
    .select(
      `id, service_commission_rate, message_unit_price, messages_per_order,
       platform_commission_rate, siigo_delivery_product_code, siigo_third_party_product_code,
       siigo_platform_product_code`
    )
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new PricingConfigError(`No se pudieron leer las tarifas: ${error.message}`);
  }

  if (!data) {
    throw new PricingConfigError(
      'No hay tarifas configuradas. Regístralas en Parametrización → Tarifas y Comisiones antes de poder recibir pedidos.'
    );
  }

  return {
    id: data.id,
    serviceCommissionRate: Number(data.service_commission_rate),
    messageUnitPrice: Number(data.message_unit_price),
    messagesPerOrder: Number(data.messages_per_order),
    platformCommissionRate: Number(data.platform_commission_rate),
    siigoDeliveryProductCode: data.siigo_delivery_product_code,
    siigoThirdPartyProductCode: data.siigo_third_party_product_code ?? null,
    siigoPlatformProductCode: data.siigo_platform_product_code ?? null,
  };
}

/**
 * La fila vigente completa. Un ajuste nuevo parte de ella: cada fila guarda la
 * configuración entera (tarifas y mínimo de compra) y repite lo que no cambia.
 */
export async function loadLatestPricingRow(supabase: SupabaseClient<any>) {
  const { data, error } = await supabase
    .from('pricing_settings_history')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new PricingConfigError(`No se pudieron leer las tarifas: ${error.message}`);
  }
  return data;
}

/** El pedido mínimo de MercaMesa: el de los comercios que no tienen uno propio. */
export interface OrderMinimums {
  price: number | null;
  weightKg: number | null;
}

/**
 * El pedido mínimo de MercaMesa vigente, en precio y en peso. `null` en un campo
 * si no hay. Cada comercio puede tener el suyo (`lib/orders/load-minimums.ts`).
 */
export async function loadOrderMinimums(supabase: SupabaseClient<any>): Promise<OrderMinimums> {
  const { data, error } = await supabase
    .from('pricing_settings_history')
    .select('order_min_price, order_min_weight_kg')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return {
    price: data?.order_min_price == null ? null : Number(data.order_min_price),
    weightKg: data?.order_min_weight_kg == null ? null : Number(data.order_min_weight_kg),
  };
}
