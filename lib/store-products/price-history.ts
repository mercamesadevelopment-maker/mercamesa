import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database_generated';
import { canManageStore } from '@/lib/auth/can-manage-store';
import { savePriceBatch } from './save-price-batch';
import {
  puedeRevertir,
  type CurrentPrices,
  type PriceChange,
  type PriceHistoryField,
  type PriceHistoryOrigin,
} from './price-history-rules';

/**
 * Historial de precios de un producto de tienda (`store_product_price_changes`).
 *
 * Lo escribe el disparador `registrar_cambio_de_precio` en cada cambio de precio
 * o precio mayorista, venga de donde venga. La tabla no tiene políticas: se lee
 * con la llave de servicio después de `canManageStore` (el tendero de la tienda,
 * el admin o el superadmin).
 */

type Service = SupabaseClient<Database>;

const num = (v: number | string | null): number | null => (v === null ? null : Number(v));

async function loadCurrent(service: Service, storeProductId: string) {
  const { data, error } = await service
    .from('store_products')
    .select('id, store_id, price_per_unit, wholesale_price')
    .eq('id', storeProductId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    storeId: data.store_id,
    prices: { price: Number(data.price_per_unit), wholesalePrice: num(data.wholesale_price) } as CurrentPrices,
  };
}

export type PriceHistoryResult =
  | { status: 'ok'; changes: PriceChange[]; current: CurrentPrices }
  | { status: 'not_found' }
  | { status: 'forbidden' };

/** Los cambios del producto, del más nuevo al más viejo, con el nombre de quien lo hizo. */
export async function loadPriceHistory(
  supabase: SupabaseClient<any>,
  service: Service,
  userId: string,
  storeProductId: string
): Promise<PriceHistoryResult> {
  const actual = await loadCurrent(service, storeProductId);
  if (!actual) return { status: 'not_found' };
  if (!(await canManageStore(supabase, actual.storeId, userId))) return { status: 'forbidden' };

  const { data, error } = await service
    .from('store_product_price_changes')
    .select('id, field, old_value, new_value, origin, reverts_id, created_at, profiles:changed_by ( full_name )')
    .eq('store_product_id', storeProductId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);

  // Vienen del más nuevo al más viejo: el primero de cada campo es el último cambio.
  const ultimo: Partial<Record<PriceHistoryField, string>> = {};
  for (const r of data ?? []) ultimo[r.field as PriceHistoryField] ??= r.id;

  const changes: PriceChange[] = (data ?? []).map((r) => {
    const cambio = {
      id: r.id,
      field: r.field as PriceHistoryField,
      oldValue: num(r.old_value),
      newValue: num(r.new_value),
      changedByName: (r.profiles as { full_name: string | null } | null)?.full_name ?? null,
      origin: r.origin as PriceHistoryOrigin,
      revertsId: r.reverts_id,
      createdAt: r.created_at,
      canRevert: false,
    };
    return { ...cambio, canRevert: puedeRevertir(cambio, actual.prices, ultimo[cambio.field] ?? null) };
  });

  return { status: 'ok', changes, current: actual.prices };
}

export type RevertPriceResult =
  | { status: 'ok' }
  | { status: 'not_found' }
  | { status: 'forbidden' }
  | { status: 'conflict'; message: string }
  | { status: 'invalid'; message: string };

/**
 * Vuelve el campo al valor que tenía antes del cambio. Pasa por `savePriceBatch`,
 * con las mismas validaciones de la tabla (un producto publicado no queda en 0,
 * el mayorista va por debajo del precio…), y queda como un cambio nuevo con
 * origen «reversión» que dice cuál deshizo.
 */
export async function revertPriceChange(
  supabase: SupabaseClient<Database>,
  service: Service,
  userId: string,
  changeId: string
): Promise<RevertPriceResult> {
  const { data: cambio, error } = await service
    .from('store_product_price_changes')
    .select('id, store_product_id, field, old_value, new_value')
    .eq('id', changeId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!cambio) return { status: 'not_found' };
  const field = cambio.field as PriceHistoryField;

  const actual = await loadCurrent(service, cambio.store_product_id);
  if (!actual) return { status: 'not_found' };
  if (!(await canManageStore(supabase, actual.storeId, userId))) return { status: 'forbidden' };

  const { data: ultimo, error: ultimoError } = await service
    .from('store_product_price_changes')
    .select('id')
    .eq('store_product_id', cambio.store_product_id)
    .eq('field', field)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (ultimoError) throw new Error(ultimoError.message);

  if (!puedeRevertir({ id: cambio.id, field, newValue: num(cambio.new_value) }, actual.prices, ultimo?.id ?? null)) {
    return {
      status: 'conflict',
      message: 'El precio cambió después de este registro. Revierte primero el cambio más reciente.',
    };
  }

  const anterior = num(cambio.old_value);
  const fila =
    field === 'price'
      ? { id: cambio.store_product_id, price_per_unit: anterior ?? 0 }
      : { id: cambio.store_product_id, wholesale_price: anterior };

  const r = await savePriceBatch(supabase, userId, [fila], { revierte: cambio.id });
  if (r.status === 'forbidden') return { status: 'forbidden' };
  if (r.status === 'invalid') {
    const mensajes = Object.values(r.errors[cambio.store_product_id] ?? {});
    return { status: 'invalid', message: mensajes.join(' ') || 'El valor anterior ya no es válido.' };
  }
  const fallo = Object.values(r.errors[cambio.store_product_id] ?? {});
  if (fallo.length > 0) return { status: 'invalid', message: fallo.join(' ') };
  return { status: 'ok' };
}

/** Un cambio de precio de un comercio, con su producto. */
export interface StorePriceChange {
  productId: string;
  productName: string;
  productCode: string | null;
  field: PriceHistoryField;
  oldValue: number | null;
  newValue: number | null;
  changedByName: string | null;
  origin: PriceHistoryOrigin;
  createdAt: string;
}

export const STORE_PRICE_HISTORY_MAX = 100;

/**
 * Los cambios de precio de todo un comercio o de uno de sus productos, del más
 * nuevo al más viejo. Sin `canManageStore`: quien llama ya comprobó que la persona
 * es del comercio (el MCP, con `asStoreMember`).
 *
 * `producto` es el id del producto o su código, los mismos que recibe
 * `actualizar_precio`.
 */
export async function loadStorePriceHistory(
  service: SupabaseClient<any>,
  storeId: string,
  opts: { producto?: string; since: string; limit?: number }
): Promise<StorePriceChange[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), STORE_PRICE_HISTORY_MAX);

  let query = service
    .from('store_product_price_changes')
    .select(
      'store_product_id, field, old_value, new_value, origin, created_at, profiles:changed_by ( full_name ), ' +
        'store_products!inner ( id, code, store_id, catalog_products ( name ) )'
    )
    .eq('store_products.store_id', storeId)
    .gte('created_at', opts.since)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (opts.producto) {
    const p = opts.producto.trim();
    const esId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p);
    query = esId ? query.eq('store_product_id', p) : query.ilike('store_products.code', p);
  }

  const { data, error } = await query;
  if (error) throw new Error(`No se pudo leer el historial de precios: ${error.message}`);

  return (data ?? []).map((r: any) => ({
    productId: r.store_product_id,
    productName: r.store_products?.catalog_products?.name ?? '',
    productCode: r.store_products?.code ?? null,
    field: r.field as PriceHistoryField,
    oldValue: num(r.old_value),
    newValue: num(r.new_value),
    changedByName: r.profiles?.full_name ?? null,
    origin: r.origin as PriceHistoryOrigin,
    createdAt: r.created_at,
  }));
}
