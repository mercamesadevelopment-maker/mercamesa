import { NextResponse } from 'next/server';
import { createClient } from '../../../../lib/supabase/server';
import { Database } from '../../../../types/database_generated';
import {
  PRODUCT_CODE_UNIQUE_INDEX,
  duplicateProductCodeMessage,
  productCodeOrNull,
  validateProductCode,
} from '@/lib/products/product-code';
import { canManageStore } from '@/lib/auth/can-manage-store';
import { explainCatalogDenial, findExclusivityViolations } from '@/lib/catalog/visibility';
import { publishesWithoutPrice, UNPRICED_PUBLISH_MESSAGE } from '@/lib/store-products/price-grid';

type StoreProductUpdate = Database['public']['Tables']['store_products']['Update'];

const MAX_FEATURED_PER_STORE = 5;
const MAX_FEATURED_MESSAGE = `Ya tienes ${MAX_FEATURED_PER_STORE} productos destacados. Quita uno para destacar otro.`;

interface CurrentRow {
  store_id: string;
  catalog_product_id: string;
  is_featured: boolean;
  is_active: boolean;
  price_per_unit: number;
}

/**
 * Carga la fila y verifica que el usuario pueda gestionar su tienda.
 *
 * store_products no tiene RLS, así que sin esto cualquier usuario autenticado
 * podía editar o borrar el inventario de una tienda ajena conociendo su id.
 */
async function loadAndAuthorize(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  userId: string
): Promise<{ current: CurrentRow } | { response: NextResponse }> {
  const { data: current, error } = await supabase
    .from('store_products')
    .select('store_id, catalog_product_id, is_featured, is_active, price_per_unit')
    .eq('id', id)
    .single();

  if (error || !current) {
    return { response: NextResponse.json({ error: 'Producto no encontrado.' }, { status: 404 }) };
  }

  if (!(await canManageStore(supabase, current.store_id, userId))) {
    return {
      response: NextResponse.json({ error: 'No tienes permisos sobre este comercio.' }, { status: 403 }),
    };
  }

  return { current: current as CurrentRow };
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authorized = await loadAndAuthorize(supabase, id, user.id);
    if ('response' in authorized) return authorized.response;
    const { current } = authorized;

    const body = await request.json();

    // Mover el producto a otra tienda o apuntarlo a otro producto del catálogo
    // vuelve a poner en juego la exclusividad, así que se valida el par final.
    const targetStoreId = body.store_id ?? current.store_id;
    const targetCatalogProductId = body.catalog_product_id ?? current.catalog_product_id;

    if (targetStoreId !== current.store_id) {
      if (!(await canManageStore(supabase, targetStoreId, user.id))) {
        return NextResponse.json(
          { error: 'No tienes permisos sobre el comercio destino.' },
          { status: 403 }
        );
      }
    }

    if (
      targetStoreId !== current.store_id ||
      targetCatalogProductId !== current.catalog_product_id
    ) {
      const par = { storeId: targetStoreId, catalogProductId: targetCatalogProductId };
      const violations = await findExclusivityViolations(supabase, [par]);
      if (violations.length > 0) {
        return NextResponse.json({ error: await explainCatalogDenial(supabase, par) }, { status: 403 });
      }
    }

    const updateData: StoreProductUpdate = {};

    if (body.price_per_unit !== undefined) updateData.price_per_unit = Number(body.price_per_unit);
    if (body.stock !== undefined) updateData.stock = Number(body.stock);
    if (body.min_order_qty !== undefined) updateData.min_order_qty = Number(body.min_order_qty);
    if (body.wholesale_price !== undefined) updateData.wholesale_price = body.wholesale_price ? Number(body.wholesale_price) : null;
    if (body.wholesale_min_qty !== undefined) updateData.wholesale_min_qty = body.wholesale_min_qty ? Number(body.wholesale_min_qty) : null;
    if (body.is_active !== undefined) updateData.is_active = Boolean(body.is_active);
    if (body.unit_id !== undefined) updateData.unit_id = body.unit_id;
    if (body.store_id !== undefined) updateData.store_id = body.store_id;
    if (body.catalog_product_id !== undefined) updateData.catalog_product_id = body.catalog_product_id;

    if (
      publishesWithoutPrice(
        updateData.is_active ?? current.is_active,
        Number(updateData.price_per_unit ?? current.price_per_unit)
      )
    ) {
      return NextResponse.json({ error: UNPRICED_PUBLISH_MESSAGE }, { status: 400 });
    }

    // Vaciarlo al editar va como null y la base le asigna uno nuevo (`MM-000123`).
    if (body.code !== undefined) {
      const codeError = validateProductCode(body.code);
      if (codeError) {
        return NextResponse.json({ error: codeError }, { status: 400 });
      }
      updateData.code = productCodeOrNull(body.code);
    }

    if (body.is_featured !== undefined) {
      const wantsFeatured = Boolean(body.is_featured);

      if (wantsFeatured && !current.is_featured) {
        const { count, error: countError } = await supabase
          .from('store_products')
          .select('id', { count: 'exact', head: true })
          .eq('store_id', targetStoreId)
          .eq('is_featured', true);

        if (countError) {
          return NextResponse.json({ error: countError.message }, { status: 400 });
        }

        if ((count ?? 0) >= MAX_FEATURED_PER_STORE) {
          return NextResponse.json({ error: MAX_FEATURED_MESSAGE }, { status: 400 });
        }
      }

      updateData.is_featured = wantsFeatured;
      updateData.featured_at = wantsFeatured ? new Date().toISOString() : null;
    }

    updateData.last_price_update = new Date().toISOString();
    // Para el historial de precios (el disparador las lee y las vacía).
    updateData.price_changed_by = user.id;
    updateData.price_change_origin = 'panel';

    const { data, error } = await supabase.from('store_products').update(updateData).eq('id', id).select().single();

    if (error) {
      if (error.code === '23505' && error.message.includes(PRODUCT_CODE_UNIQUE_INDEX)) {
        return NextResponse.json({ error: duplicateProductCodeMessage(body.code) }, { status: 409 });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authorized = await loadAndAuthorize(supabase, id, user.id);
    if ('response' in authorized) return authorized.response;

    /**
     * Se cuenta ANTES de intentar, para poder decir cuántos pedidos son.
     *
     * De las cuatro claves foráneas que apuntan a `store_products`, solo
     * `order_items` bloquea el borrado; `cart_items`, `product_stock_movements`
     * y `store_offers` van en cascada. El mensaje anterior culpaba a las tres
     * —«pedidos, carritos o movimientos de stock»— y era engañoso en las dos
     * direcciones: esas dos últimas no impiden nada, se destruyen calladas.
     */
    const { count: pedidos } = await supabase
      .from('order_items')
      .select('id', { count: 'exact', head: true })
      .eq('store_product_id', id);

    if ((pedidos ?? 0) > 0) {
      const message = [
        `Este producto aparece en ${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'} y no se puede eliminar:`,
        'borrarlo se llevaría por delante ese historial de ventas.',
        '',
        'Desactívalo para que deje de mostrarse en el comercio sin perder nada.',
      ].join('\n');

      return NextResponse.json({ error: message, orderCount: pedidos }, { status: 409 });
    }

    const { error } = await supabase.from('store_products').delete().eq('id', id);

    if (error) {
      // Red de seguridad: alguien pudo comprarlo entre el conteo de arriba y
      // este borrado.
      if (error.code === '23503') {
        return NextResponse.json(
          {
            error:
              'Alguien compró este producto mientras lo eliminabas, así que ya no se puede borrar. Desactívalo.',
          },
          { status: 409 }
        );
      }

      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ message: 'Deleted successfully' }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
