import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database_generated';
import { formatOrderCode } from '@/lib/orders/order-code';
import { loadStorefrontByIds, type toStorefrontItem } from '@/lib/store-products/storefront';
import {
  itemsFromOrder,
  listNameFromOrder,
  mergeItem,
  ownerFirstName,
  roundQty,
  validateListName,
  validateQuantity,
} from './rules';

/**
 * Listas de compras (`shopping_lists`, `shopping_list_items`).
 *
 * Las del usuario se leen y escriben con su sesión: las políticas dejan todo
 * al dueño y nada a los demás. Una lista compartida la lee el servidor con la
 * llave de servicio, después de encontrarla por su `share_token`.
 */

type Client = SupabaseClient<Database>;
export type StorefrontItem = ReturnType<typeof toStorefrontItem>;

export interface ShoppingListSummary {
  id: string;
  name: string;
  itemCount: number;
  shareToken: string | null;
  updatedAt: string;
}

export interface ShoppingListItemView {
  id: string;
  storeProductId: string;
  quantity: number;
  /** El nombre del catálogo: sale aunque el producto ya no esté en la vitrina. */
  name: string;
  storeId: string;
  storeName: string;
  pickupGroup: string | null;
  /** El producto como lo muestra la vitrina hoy, con su oferta; `null` si ya no se muestra. */
  product: StorefrontItem | null;
}

export interface ShoppingListDetail {
  id: string;
  name: string;
  shareToken: string | null;
  updatedAt: string;
  items: ShoppingListItemView[];
}

export type Result<T> = { status: 'ok'; data: T } | { status: 'not_found' } | { status: 'invalid'; error: string };

const notFound = { status: 'not_found' } as const;
const invalid = (error: string) => ({ status: 'invalid', error }) as const;
const ok = <T>(data: T) => ({ status: 'ok', data }) as const;

function newShareToken(): string {
  return randomBytes(18).toString('hex');
}

/** Las listas del usuario, la más reciente primero. */
export async function listLists(supabase: Client, userId: string): Promise<ShoppingListSummary[]> {
  const { data, error } = await supabase
    .from('shopping_lists')
    .select('id, name, share_token, updated_at, shopping_list_items ( count )')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    shareToken: l.share_token,
    updatedAt: l.updated_at,
    itemCount: (l.shopping_list_items as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
}

/**
 * Los renglones con el precio de hoy. `client` lee los renglones (la sesión del
 * dueño, o la llave de servicio para una compartida); la vitrina se lee siempre
 * con `storefront`, que es pública.
 */
async function loadItems(client: Client, storefront: Client, listId: string): Promise<ShoppingListItemView[]> {
  const { data, error } = await client
    .from('shopping_list_items')
    .select(
      'id, store_product_id, quantity, created_at, store_products ( store_id, catalog_products ( name ), stores ( name, pickup_group ) )'
    )
    .eq('list_id', listId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);

  const filas = data ?? [];
  const vitrina = await loadStorefrontByIds(
    storefront,
    filas.map((f) => f.store_product_id)
  );

  return filas.map((f) => {
    const sp = f.store_products as unknown as {
      store_id: string;
      catalog_products: { name: string | null } | null;
      stores: { name: string | null; pickup_group: string | null } | null;
    } | null;
    const product = vitrina.get(f.store_product_id) ?? null;
    return {
      id: f.id,
      storeProductId: f.store_product_id,
      quantity: Number(f.quantity),
      name: product?.catalog_products.name ?? sp?.catalog_products?.name ?? 'Producto',
      storeId: sp?.store_id ?? product?.store_id ?? '',
      storeName: sp?.stores?.name ?? product?.stores.name ?? 'Comercio',
      pickupGroup: sp?.stores?.pickup_group ?? null,
      product,
    };
  });
}

async function loadOwnList(supabase: Client, userId: string, listId: string) {
  const { data, error } = await supabase
    .from('shopping_lists')
    .select('id, name, share_token, updated_at')
    .eq('id', listId)
    .eq('owner_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getList(supabase: Client, userId: string, listId: string): Promise<Result<ShoppingListDetail>> {
  const lista = await loadOwnList(supabase, userId, listId);
  if (!lista) return notFound;
  const items = await loadItems(supabase, supabase, listId);
  return ok({ id: lista.id, name: lista.name, shareToken: lista.share_token, updatedAt: lista.updated_at, items });
}

export async function createList(supabase: Client, userId: string, name: unknown): Promise<Result<{ id: string }>> {
  const error = validateListName(name);
  if (error) return invalid(error);
  const { data, error: dbError } = await supabase
    .from('shopping_lists')
    .insert({ owner_id: userId, name: (name as string).trim() })
    .select('id')
    .single();
  if (dbError) throw new Error(dbError.message);
  return ok({ id: data.id });
}

export async function renameList(
  supabase: Client,
  userId: string,
  listId: string,
  name: unknown
): Promise<Result<null>> {
  const error = validateListName(name);
  if (error) return invalid(error);
  const { data, error: dbError } = await supabase
    .from('shopping_lists')
    .update({ name: (name as string).trim() })
    .eq('id', listId)
    .eq('owner_id', userId)
    .select('id');
  if (dbError) throw new Error(dbError.message);
  return data?.length ? ok(null) : notFound;
}

export async function deleteList(supabase: Client, userId: string, listId: string): Promise<Result<null>> {
  const { data, error } = await supabase
    .from('shopping_lists')
    .delete()
    .eq('id', listId)
    .eq('owner_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return data?.length ? ok(null) : notFound;
}

/** Agrega el producto; si ya estaba, suma la cantidad. Solo productos que la vitrina muestra. */
export async function addItem(
  supabase: Client,
  userId: string,
  listId: string,
  storeProductId: unknown,
  quantity: unknown
): Promise<Result<{ quantity: number }>> {
  if (typeof storeProductId !== 'string' || !storeProductId) return invalid('Falta el producto.');
  const qtyError = validateQuantity(quantity);
  if (qtyError) return invalid(qtyError);

  if (!(await loadOwnList(supabase, userId, listId))) return notFound;

  const vitrina = await loadStorefrontByIds(supabase, [storeProductId]);
  if (!vitrina.has(storeProductId)) return invalid('Ese producto ya no está disponible.');

  const { data: actual, error: readError } = await supabase
    .from('shopping_list_items')
    .select('id, quantity')
    .eq('list_id', listId)
    .eq('store_product_id', storeProductId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);

  const nueva = mergeItem(actual ? Number(actual.quantity) : 0, roundQty(Number(quantity)));
  const { error } = actual
    ? await supabase.from('shopping_list_items').update({ quantity: nueva }).eq('id', actual.id)
    : await supabase
        .from('shopping_list_items')
        .insert({ list_id: listId, store_product_id: storeProductId, quantity: nueva });
  if (error) throw new Error(error.message);
  return ok({ quantity: nueva });
}

export async function setItemQty(
  supabase: Client,
  userId: string,
  listId: string,
  itemId: string,
  quantity: unknown
): Promise<Result<null>> {
  const qtyError = validateQuantity(quantity);
  if (qtyError) return invalid(qtyError);
  if (!(await loadOwnList(supabase, userId, listId))) return notFound;

  const { data, error } = await supabase
    .from('shopping_list_items')
    .update({ quantity: roundQty(Number(quantity)) })
    .eq('id', itemId)
    .eq('list_id', listId)
    .select('id');
  if (error) throw new Error(error.message);
  return data?.length ? ok(null) : notFound;
}

export async function removeItem(supabase: Client, userId: string, listId: string, itemId: string): Promise<Result<null>> {
  if (!(await loadOwnList(supabase, userId, listId))) return notFound;
  const { data, error } = await supabase
    .from('shopping_list_items')
    .delete()
    .eq('id', itemId)
    .eq('list_id', listId)
    .select('id');
  if (error) throw new Error(error.message);
  return data?.length ? ok(null) : notFound;
}

/** Devuelve el token; si ya estaba compartida, el mismo de antes. */
export async function shareList(supabase: Client, userId: string, listId: string): Promise<Result<{ token: string }>> {
  const lista = await loadOwnList(supabase, userId, listId);
  if (!lista) return notFound;
  if (lista.share_token) return ok({ token: lista.share_token });

  const token = newShareToken();
  const { error } = await supabase.from('shopping_lists').update({ share_token: token }).eq('id', listId);
  if (error) throw new Error(error.message);
  return ok({ token });
}

/** El link que ya se mandó deja de servir. */
export async function unshareList(supabase: Client, userId: string, listId: string): Promise<Result<null>> {
  if (!(await loadOwnList(supabase, userId, listId))) return notFound;
  const { error } = await supabase.from('shopping_lists').update({ share_token: null }).eq('id', listId);
  if (error) throw new Error(error.message);
  return ok(null);
}

async function insertItems(supabase: Client, listId: string, items: { storeProductId: string; quantity: number }[]) {
  if (items.length === 0) return;
  const { error } = await supabase
    .from('shopping_list_items')
    .insert(items.map((i) => ({ list_id: listId, store_product_id: i.storeProductId, quantity: i.quantity })));
  if (error) throw new Error(error.message);
}

/**
 * Una lista con los productos de un pedido del usuario.
 *
 * `orders` y `order_items` no tienen RLS: se leen con la llave de servicio y se
 * comprueba aquí que el pedido sea suyo. La lista se crea con su sesión.
 */
export async function createListFromOrder(
  supabase: Client,
  service: Client,
  userId: string,
  orderId: unknown
): Promise<Result<{ id: string; name: string }>> {
  if (typeof orderId !== 'string' || !orderId) return invalid('Falta el pedido.');

  const { data: pedido, error } = await service
    .from('orders')
    .select('id, code, buyer_id')
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!pedido || pedido.buyer_id !== userId) return notFound;

  const { data: renglones, error: itemsError } = await service
    .from('order_items')
    .select('store_product_id, quantity')
    .eq('order_id', orderId);
  if (itemsError) throw new Error(itemsError.message);

  const items = itemsFromOrder(renglones ?? []);
  if (items.length === 0) return invalid('Ese pedido no tiene productos.');

  const name = listNameFromOrder(formatOrderCode(pedido.code, pedido.id));
  const { data: lista, error: insertError } = await supabase
    .from('shopping_lists')
    .insert({ owner_id: userId, name, source_order_id: pedido.id })
    .select('id')
    .single();
  if (insertError) throw new Error(insertError.message);

  await insertItems(supabase, lista.id, items);
  return ok({ id: lista.id, name });
}

export interface SharedListView extends ShoppingListDetail {
  /** Solo el primer nombre de quien la compartió. */
  ownerName: string | null;
  isOwner: boolean;
}

async function findShared(service: Client, token: string) {
  if (!/^[0-9a-f]{20,64}$/.test(token)) return null;
  const { data, error } = await service
    .from('shopping_lists')
    .select('id, name, owner_id, share_token, updated_at, profiles:owner_id ( full_name )')
    .eq('share_token', token)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** La lista compartida, para cualquier usuario con sesión que tenga el link. */
export async function getSharedList(
  supabase: Client,
  service: Client,
  userId: string,
  token: string
): Promise<Result<SharedListView>> {
  const lista = await findShared(service, token);
  if (!lista) return notFound;
  const items = await loadItems(service, supabase, lista.id);
  const isOwner = lista.owner_id === userId;
  return ok({
    id: lista.id,
    name: lista.name,
    // El token solo se le devuelve al dueño; quien la abre ya lo tiene en el link.
    shareToken: isOwner ? lista.share_token : null,
    updatedAt: lista.updated_at,
    items,
    ownerName: ownerFirstName((lista.profiles as unknown as { full_name: string | null } | null)?.full_name),
    isOwner,
  });
}

/** Una copia de la lista compartida, del usuario que la abre. La copia no queda compartida. */
export async function copySharedList(
  supabase: Client,
  service: Client,
  userId: string,
  token: string
): Promise<Result<{ id: string; name: string }>> {
  const lista = await findShared(service, token);
  if (!lista) return notFound;

  const { data: renglones, error } = await service
    .from('shopping_list_items')
    .select('store_product_id, quantity')
    .eq('list_id', lista.id);
  if (error) throw new Error(error.message);

  const { data: copia, error: insertError } = await supabase
    .from('shopping_lists')
    .insert({ owner_id: userId, name: lista.name })
    .select('id')
    .single();
  if (insertError) throw new Error(insertError.message);

  await insertItems(
    supabase,
    copia.id,
    (renglones ?? []).map((r) => ({ storeProductId: r.store_product_id, quantity: Number(r.quantity) }))
  );
  return ok({ id: copia.id, name: lista.name });
}
