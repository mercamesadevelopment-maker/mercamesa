import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { isPlatformAdmin } from '@/lib/auth/can-manage-store';
import { cancelOrder } from '@/lib/orders/cancel-order';
import { CancelPartError } from '@/lib/orders/cancel-store-part';
import { MIN_CANCEL_REASON } from '@/lib/orders/cancel-part-rules';

/**
 * El admin o el superadmin cancelan un pedido, o la parte de un comercio
 * (`storeOrderId`). También uno sin pagar, que el comercio no puede.
 *
 * El motivo es obligatorio: lo lee el comprador.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    // El rol, no el permiso del módulo: el comercio también tiene `orders`.
    if (!(await isPlatformAdmin(supabase, user.id))) {
      return NextResponse.json({ error: 'No tienes permisos para cancelar pedidos.' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (reason.length < MIN_CANCEL_REASON) {
      return NextResponse.json(
        { error: `Cuéntale al comprador por qué se cancela (mínimo ${MIN_CANCEL_REASON} caracteres).` },
        { status: 400 }
      );
    }

    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
    const data = await cancelOrder(service, {
      orderId: id,
      storeOrderId: typeof body.storeOrderId === 'string' ? body.storeOrderId : null,
      actorId: user.id,
      by: 'admin',
      reason,
    });

    return NextResponse.json({ data }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof CancelPartError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/orders/cancel] error no controlado', error);
    return NextResponse.json(
      { error: 'No pudimos cancelar el pedido. Intenta de nuevo en un momento.' },
      { status: 500 }
    );
  }
}
