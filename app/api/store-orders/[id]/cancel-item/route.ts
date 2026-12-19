import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { canManageStoreOrder } from '@/lib/pibox/authz';
import { CancelPartError } from '@/lib/orders/cancel-store-part';
import { cancelOrderItem } from '@/lib/orders/cancel-order-item';

/**
 * El comercio no tiene un producto del pedido (o no todo lo pedido): cancela esa
 * línea y al comprador se le abona su valor como saldo a favor.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { id } = await params;

    // El equipo del comercio o un administrador, como al cancelar la parte.
    if (!(await canManageStoreOrder(supabase, id, user.id))) {
      return NextResponse.json({ error: 'No tienes permisos sobre este pedido.' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;

    const data = await cancelOrderItem(service, {
      storeOrderId: id,
      orderItemId: typeof body.orderItemId === 'string' ? body.orderItemId : '',
      quantity: Number(body.quantity),
      reason: typeof body.reason === 'string' ? body.reason : '',
      actorId: user.id,
    });

    return NextResponse.json({ data }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof CancelPartError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[store-orders/cancel-item] error no controlado', error);
    return NextResponse.json(
      { error: 'No pudimos cancelar este producto. Intenta de nuevo en un momento.' },
      { status: 500 }
    );
  }
}
