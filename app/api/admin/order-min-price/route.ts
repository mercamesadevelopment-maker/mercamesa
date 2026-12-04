import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loadLatestPricingRow } from '@/lib/pricing/settings';
import { parseMinimumInput } from '@/lib/orders/minimum-order';

/**
 * Pedido mínimo de MercaMesa, en valor y en peso: el de los comercios que no
 * tienen uno propio (`stores.min_order_price` y `min_order_weight_kg`).
 *
 * Vive en `pricing_settings_history`: cada fila es la configuración completa de
 * un momento. Un ajuste del mínimo es una fila nueva que repite las tarifas
 * vigentes, marcada con `change_type = 'order_min_price'`.
 */
const AJUSTE_DEL_MINIMO = 'id, min_price:order_min_price, min_weight_kg:order_min_weight_kg, notes, changed_by, created_at, profiles ( full_name )';

export async function GET() {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('pricing_settings_history')
      .select(AJUSTE_DEL_MINIMO)
      .eq('change_type', 'order_min_price')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error interno del servidor';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { data: canCreate } = await supabase.rpc('has_permission', {
      module_key: 'system-settings',
      action_name: 'create',
    });

    if (!canCreate) {
      return NextResponse.json({ error: 'No tienes permisos para ajustar el precio mínimo de orden' }, { status: 403 });
    }

    const body = await request.json();
    const { min_price, notes } = body;
    // El peso es opcional: vacío es «sin peso mínimo».
    const peso = parseMinimumInput(body.min_weight_kg, 'El peso mínimo');
    if ('error' in peso) {
      return NextResponse.json({ error: peso.error }, { status: 400 });
    }

    if (min_price === undefined || min_price === null || Number(min_price) < 0) {
      return NextResponse.json({ error: 'El precio mínimo es requerido y debe ser mayor o igual a cero' }, { status: 400 });
    }

    if (!notes) {
      return NextResponse.json({ error: 'La observación del ajuste es requerida' }, { status: 400 });
    }

    const vigente = await loadLatestPricingRow(supabase);
    if (!vigente) {
      return NextResponse.json(
        { error: 'Primero registra las tarifas en «Tarifas y Comisiones»: el mínimo se guarda junto con ellas' },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from('pricing_settings_history')
      .insert({
        service_commission_rate: vigente.service_commission_rate,
        message_unit_price: vigente.message_unit_price,
        messages_per_order: vigente.messages_per_order,
        platform_commission_rate: vigente.platform_commission_rate,
        siigo_delivery_product_code: vigente.siigo_delivery_product_code,
        siigo_third_party_product_code: vigente.siigo_third_party_product_code,
        siigo_platform_product_code: vigente.siigo_platform_product_code,
        order_min_price: Number(min_price),
        order_min_weight_kg: peso.value,
        change_type: 'order_min_price',
        notes,
        changed_by: user.id,
      })
      .select(AJUSTE_DEL_MINIMO)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error interno del servidor';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
