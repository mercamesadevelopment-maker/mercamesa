import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { productMinQty } from '@/lib/orders/product-minimum';
import { loadOrderMinPrice } from '@/lib/pricing/settings';
import { loadMaxStoresPerOrder } from '@/lib/orders/store-limit-settings';
import { CartItem } from '@/features/cart/types/cart.types';
import { getSupabaseImageUrl, PRESET_THUMBNAIL } from '@/lib/supabase/supabase-image';

/**
 * Fetch active cart items for a given buyer from Supabase and map them to full CartItem objects,
 * verifying offer validity and measurement units.
 */
export async function fetchCart(buyerId: string): Promise<CartItem[]> {
  const supabase = createSupabaseBrowserClient();
  const now = new Date();

  const { data, error } = await supabase
    .from('cart_items')
    .select(`
      id,
      quantity,
      offer_id,
      notes,
      store_products (
        id,
        price_per_unit,
        wholesale_price,
        stock,
        min_order_qty,
        wholesale_min_qty,
        store_id,
        unit_id,
        catalog_products ( name, image_url, categories ( name ) ),
        stores ( name, marketplace_id ),
        measurement_units ( id, name, abbreviation ),
        store_offers ( id, discount_pct, special_price, label, max_qty_per_order, starts_at, ends_at, status )
      )
    `)
    .eq('buyer_id', buyerId)
    .eq('status', 'active');

  if (error) {
    throw error;
  }

  if (!data) return [];

  const itemsToUpdateOfferNull: string[] = [];

  const resultCart: CartItem[] = data.map((item: any) => {
    const sp = item.store_products;
    const imageUrl = sp?.catalog_products?.image_url
      ? getSupabaseImageUrl('products', sp.catalog_products.image_url, PRESET_THUMBNAIL)
      : null;

    let retailPrice = Number(sp?.price_per_unit || 0);
    let wsPrice = Number(sp?.wholesale_price || sp?.price_per_unit || 0);
    // El precio de lista, antes de que la oferta lo pise. Se guarda solo si al
    // final hubo descuento: es lo que permite tachar el original en el carrito.
    const precioDeLista = retailPrice;
    let listPrice: number | undefined = undefined;
    let offerExpired = false;
    let originalOfferPrice: number | undefined = undefined;
    let validOfferId: string | null = item.offer_id || null;
    let offerMaxQty: number | null = null;

    // Verificar si el ítem tenía una oferta vinculada o si hay ofertas en store_offers
    const offersList = Array.isArray(sp?.store_offers) ? sp.store_offers : [];

    if (item.offer_id) {
      const linkedOffer = offersList.find((o: any) => o.id === item.offer_id);

      const isStillValid =
        linkedOffer &&
        linkedOffer.status === 'active' &&
        new Date(linkedOffer.starts_at) <= now &&
        (!linkedOffer.ends_at || new Date(linkedOffer.ends_at) >= now);

      if (isStillValid) {
        offerMaxQty = linkedOffer.max_qty_per_order == null ? null : Number(linkedOffer.max_qty_per_order);
        if (linkedOffer.special_price != null) {
          retailPrice = Number(linkedOffer.special_price);
        } else if (linkedOffer.discount_pct != null) {
          retailPrice = Math.round(retailPrice * (1 - Number(linkedOffer.discount_pct) / 100));
        }
        if (retailPrice < precioDeLista) listPrice = precioDeLista;
      } else {
        // La oferta expiró durante la permanencia en el carrito
        offerExpired = true;
        validOfferId = null;
        if (linkedOffer) {
          originalOfferPrice = linkedOffer.special_price != null ? Number(linkedOffer.special_price) : undefined;
        }
        itemsToUpdateOfferNull.push(item.id);
      }
    } else {
      // Buscar si existe alguna oferta activa vigente para aplicar por defecto
      const activeOffer = offersList.find(
        (o: any) =>
          o.status === 'active' &&
          new Date(o.starts_at) <= now &&
          (!o.ends_at || new Date(o.ends_at) >= now)
      );

      if (activeOffer) {
        validOfferId = activeOffer.id;
        offerMaxQty = activeOffer.max_qty_per_order == null ? null : Number(activeOffer.max_qty_per_order);
        if (activeOffer.special_price != null) {
          retailPrice = Number(activeOffer.special_price);
        } else if (activeOffer.discount_pct != null) {
          retailPrice = Math.round(retailPrice * (1 - Number(activeOffer.discount_pct) / 100));
        }
        if (retailPrice < precioDeLista) listPrice = precioDeLista;
      }
    }

    return {
      id: sp?.id || item.id,
      name: sp?.catalog_products?.name || 'Producto',
      cat: sp?.catalog_products?.categories?.name || 'Sin Categoría',
      retailPrice,
      wsPrice,
      ws20: Math.floor(retailPrice * 0.75),
      ws50: Math.floor(retailPrice * 0.7),
      stock: Number(sp?.stock || 0),
      unit: sp?.measurement_units?.abbreviation || 'und',
      unitId: sp?.unit_id || sp?.measurement_units?.id || '',
      unitName: sp?.measurement_units?.name || '',
      emoji: sp?.catalog_products?.emoji || '📦',
      image: imageUrl,
      plazaId: 1,
      storeId: sp?.store_id || '',
      storeName: sp?.stores?.name || 'Comercio',
      qty: item.quantity,
      wsMin: Number(sp?.wholesale_min_qty || 0),
      minStock: Number(sp?.min_order_qty || 0),
      minQty: productMinQty(sp?.min_order_qty, sp?.wholesale_min_qty),
      desc: sp?.description || '',
      status: sp?.is_active ? 'active' : 'inactive',
      offerId: validOfferId,
      offerExpired,
      originalOfferPrice,
      listPrice,
      offerMaxQty,
      notes: item.notes || '',
    } as unknown as CartItem;
  });

  // Limpiar asincrónicamente los offer_id vencidos en la base de datos
  if (itemsToUpdateOfferNull.length > 0) {
    supabase
      .from('cart_items')
      .update({ offer_id: null })
      .in('id', itemsToUpdateOfferNull)
      .then(({ error }) => {
        if (error) console.error('Error desvinculando offer_id vencidos:', error);
      });
  }

  return resultCart;
}

const pickupGroups = new Map<string, string | null>();

/**
 * El punto de recogida de una tienda (`stores.pickup_group`), o `null` si no se
 * pudo saber. Es lo que decide si dos tiendas pueden ir en el mismo pedido.
 *
 * Se guarda en memoria: no cambia mientras se compra, y se pregunta cada vez
 * que se agrega un producto de una tienda distinta.
 */
export async function fetchPickupGroup(storeId: string): Promise<string | null> {
  if (pickupGroups.has(storeId)) return pickupGroups.get(storeId) ?? null;

  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.from('stores').select('pickup_group').eq('id', storeId).maybeSingle();

  // Un fallo no se guarda: la próxima vez se vuelve a preguntar.
  if (error) return null;

  const group = (data as { pickup_group?: string | null } | null)?.pickup_group ?? null;
  pickupGroups.set(storeId, group);
  return group;
}

/**
 * Insert or update a cart item quantity in the database with optional offerId.
 */
export async function addToCartDb(
  buyerId: string,
  storeProductId: string,
  quantity: number,
  offerId?: string | null
): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  // Buscar item activo existente
  const { data: existing, error: findError } = await supabase
    .from('cart_items')
    .select('id, quantity')
    .eq('buyer_id', buyerId)
    .eq('store_product_id', storeProductId)
    .eq('status', 'active')
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const { error: updateError } = await supabase
      .from('cart_items')
      .update({
        quantity: existing.quantity + quantity,
        offer_id: offerId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);

    if (updateError) throw updateError;
  } else {
    const { error: insertError } = await supabase
      .from('cart_items')
      .insert({
        buyer_id: buyerId,
        store_product_id: storeProductId,
        quantity,
        offer_id: offerId || null,
        status: 'active',
      });

    if (insertError) throw insertError;
  }
}

/**
 * Update the quantity of a cart item.
 */
export async function updateCartQtyDb(buyerId: string, storeProductId: string, quantity: number): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { error } = await supabase
    .from('cart_items')
    .update({ quantity: quantity, updated_at: new Date().toISOString() })
    .eq('buyer_id', buyerId)
    .eq('store_product_id', storeProductId)
    .eq('status', 'active');

  if (error) throw error;
}

/**
 * Update the buyer notes/specifications for a cart item.
 */
export async function updateCartItemNotesDb(buyerId: string, storeProductId: string, notes: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { error } = await supabase
    .from('cart_items')
    .update({ notes: notes || null, updated_at: new Date().toISOString() })
    .eq('buyer_id', buyerId)
    .eq('store_product_id', storeProductId)
    .eq('status', 'active');

  if (error) throw error;
}

/**
 * Remove an item from the active cart.
 */
export async function removeFromCartDb(buyerId: string, storeProductId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { error } = await supabase
    .from('cart_items')
    .delete()
    .eq('buyer_id', buyerId)
    .eq('store_product_id', storeProductId)
    .eq('status', 'active');

  if (error) throw error;
}

/**
 * Clear the active cart.
 */
export async function clearCartDb(buyerId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { error } = await supabase
    .from('cart_items')
    .delete()
    .eq('buyer_id', buyerId)
    .eq('status', 'active');

  if (error) throw error;
}

/**
 * Mark specified active cart items as pending and link them to an order.
 */
export async function checkoutCartDb(buyerId: string, orderId: string, storeProductIds: string[]): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { error } = await supabase
    .from('cart_items')
    .update({
      status: 'pending',
      order_id: orderId,
      updated_at: new Date().toISOString(),
    })
    .eq('buyer_id', buyerId)
    .eq('status', 'active')
    .in('store_product_id', storeProductIds);

  if (error) throw error;
}

/**
 * Revert pending cart items back to active status (e.g. if payment is rejected).
 */
export async function revertCartDb(orderId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { data: pendingItems, error: fetchError } = await supabase
    .from('cart_items')
    .select('id, buyer_id, store_product_id, quantity')
    .eq('order_id', orderId);

  if (fetchError) throw fetchError;
  if (!pendingItems) return;

  for (const item of pendingItems) {
    const { data: activeItem, error: activeError } = await supabase
      .from('cart_items')
      .select('id, quantity')
      .eq('buyer_id', item.buyer_id)
      .eq('store_product_id', item.store_product_id)
      .eq('status', 'active')
      .maybeSingle();

    if (activeError) throw activeError;

    if (activeItem) {
      const { error: updateError } = await supabase
        .from('cart_items')
        .update({ quantity: activeItem.quantity + item.quantity, updated_at: new Date().toISOString() })
        .eq('id', activeItem.id);

      if (updateError) throw updateError;

      const { error: deleteError } = await supabase
        .from('cart_items')
        .delete()
        .eq('id', item.id);

      if (deleteError) throw deleteError;
    } else {
      const { error: updateError } = await supabase
        .from('cart_items')
        .update({ status: 'active', order_id: null, updated_at: new Date().toISOString() })
        .eq('id', item.id);

      if (updateError) throw updateError;
    }
  }
}

/**
 * Devuelve al carrito los ítems que quedaron atrapados en `pending`.
 *
 * Desde diciembre de 2026 la vía de ZonaPagos ya no pasa la canasta a `pending`:
 * se queda activa y lo comprado lo borra el trigger `vaciar_canasta_al_aprobar`.
 * Esto queda para los renglones de antes y para el pago con tarjeta guardada.
 *
 * Al confirmar un pedido, los ítems pasan a `pending` y el carrito se vacía en
 * pantalla. Si el comprador paga o el pago es rechazado, la página de estado de
 * pago los resuelve. Pero si simplemente abandona —cierra la pestaña, vuelve
 * desde otra, o la pasarela se abrió aparte— nadie los resuelve: se quedan en
 * `pending` para siempre y, como `fetchCart` solo trae los `active`, el carrito
 * queda vacío de forma permanente.
 *
 * Antes esto se intentaba con una clave en `sessionStorage`, que es por pestaña
 * y justamente no sobrevive esos casos. Acá se parte del comprador y del estado
 * real de sus órdenes, así que funciona sin importar cómo haya vuelto — y repara
 * de paso los carritos que ya estaban perdidos.
 *
 * Se ejecuta al hidratar la sesión.
 *
 * Mientras el pedido se pueda pagar, sus productos NO vuelven: son de ese
 * pedido, y el comprador lo retoma con «Pagar» en «Mis órdenes». Antes volvía
 * todo lo que no estuviera aprobado, y con la sonda caída nada llegaba a
 * aprobado: el carrito seguía lleno aunque hubiera pedidos pendientes, y cada
 * «Confirmar y pagar» creaba otro. Vuelven cuando el pedido vence, se cancela o
 * el último pago se rechaza.
 *
 * Ojo: esto puede dejar la canasta con tiendas que no despachan juntas, si el
 * comprador agregó algo de otra plaza mientras los suyos estaban en `pending`
 * (con la canasta vacía en pantalla, `addToCart` no tiene con qué comparar). Se
 * deja así a propósito —el trabajo de esta función es no perder ítems—: la
 * cotización lo rechaza con un mensaje claro y el comprador quita lo que sobra.
 */
export async function recoverAbandonedCartDb(buyerId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { data: stuck, error } = await supabase
    .from('cart_items')
    .select('id, order_id, orders ( payment_status, payable_until )')
    .eq('buyer_id', buyerId)
    .eq('status', 'pending');

  if (error) throw error;
  if (!stuck || stuck.length === 0) return;

  // La compra se concretó: el carrito ya cumplió su función.
  const paidOrderIds = Array.from(
    new Set(
      stuck
        .filter((i: any) => i.orders?.payment_status === 'approved')
        .map((i: any) => i.order_id)
        .filter(Boolean)
    )
  ) as string[];

  // Pago rechazado, o pedido que ya no se puede pagar (vencido o cancelado):
  // vuelve al carrito. `revertCartDb` ya resuelve la fusión de cantidades cuando
  // el comprador volvió a agregar el mismo producto.
  const ahora = Date.now();
  const abandonedOrderIds = Array.from(
    new Set(
      stuck
        .filter((i: any) => {
          const o = i.orders;
          if (!o || o.payment_status === 'approved') return false;
          if (o.payment_status === 'rejected') return true;
          return !o.payable_until || new Date(o.payable_until).getTime() <= ahora;
        })
        .map((i: any) => i.order_id)
        .filter(Boolean)
    )
  ) as string[];

  for (const orderId of paidOrderIds) {
    await deleteCartForOrderDb(orderId);
  }

  for (const orderId of abandonedOrderIds) {
    await revertCartDb(orderId);
  }

  // Ítems en `pending` sin orden asociada: no hay nada que consultar, así que
  // devolverlos al carrito es lo único razonable.
  const orphanIds = stuck.filter((i: any) => !i.order_id).map((i: any) => i.id);
  if (orphanIds.length > 0) {
    const { error: orphanError } = await supabase
      .from('cart_items')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .in('id', orphanIds);

    if (orphanError) throw orphanError;
  }
}

/**
 * Si el comprador tiene un pedido que todavía puede pagar. Es lo que explica un
 * carrito vacío después de un pago que no terminó.
 */
export async function hasPayableOrder(buyerId: string): Promise<boolean> {
  const supabase = createSupabaseBrowserClient();

  const { data, error } = await supabase
    .from('orders')
    .select('id, payable_until')
    .eq('buyer_id', buyerId)
    .eq('status', 'pending')
    .is('client_id', null)
    .is('expired_at', null)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error || !data) return false;
  const ahora = Date.now();
  return (data as any[]).some(
    (o) => o.payable_until && new Date(o.payable_until).getTime() > ahora
  );
}

/**
 * Delete pending cart items permanently (e.g. if payment is approved).
 */
export async function deleteCartForOrderDb(orderId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();

  const { error } = await supabase
    .from('cart_items')
    .delete()
    .eq('order_id', orderId);

  if (error) throw error;
}

/**
 * El valor mínimo de compra vigente, o `null` si nunca se ha fijado uno.
 *
 * Se lee desde el navegador a propósito: el mínimo depende solo del valor de los
 * productos, no del domicilio, así que el carrito puede avisar en el primer paso
 * en vez de dejar al comprador llegar hasta "Confirmar y pagar" para enterarse.
 * La política de SELECT de `pricing_settings_history` ya está abierta a
 * `authenticated`, así que no hace falta una ruta nueva; `GET
 * /api/admin/order-min-price` no sirve acá porque devuelve el historial completo
 * con el nombre de quién hizo cada ajuste.
 *
 * Esto es un aviso, no la regla: `POST /api/orders` vuelve a comprobarlo contra
 * la base y es el que decide.
 */
export async function fetchOrderMinPrice(): Promise<number | null> {
  return loadOrderMinPrice(createSupabaseBrowserClient());
}

/** El máximo de comercios por pedido. Igual que el mínimo: un aviso; decide el servidor. */
export async function fetchMaxStoresPerOrder(): Promise<number> {
  return loadMaxStoresPerOrder(createSupabaseBrowserClient());
}
