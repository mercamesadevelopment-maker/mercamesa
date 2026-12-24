import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { cancelOrder } from '@/lib/orders/cancel-order';
import { CancelPartError } from '@/lib/orders/cancel-store-part';

/**
 * El comprador cancela su pedido, o lo de un comercio (`storeOrderId`).
 *
 * Sin pagar, se cancela entero. Pagado, mientras el comercio no haya empezado a
 * empacar, y lo pagado le queda como saldo a favor. El motivo es opcional.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { id } = await params;
    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;

    // Solo el dueño. Un pedido de otro responde igual que uno que no existe.
    const { data: order } = await service.from('orders').select('buyer_id').eq('id', id).maybeSingle();
    if (!order || (order as any).buyer_id !== user.id) {
      return NextResponse.json({ error: 'No encontramos ese pedido.' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const data = await cancelOrder(service, {
      orderId: id,
      storeOrderId: typeof body.storeOrderId === 'string' ? body.storeOrderId : null,
      actorId: user.id,
      by: 'buyer',
      reason: typeof body.reason === 'string' ? body.reason.slice(0, 500) : '',
    });

    return NextResponse.json({ data }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof CancelPartError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[orders/cancel] error no controlado', error);
    return NextResponse.json(
      { error: 'No pudimos cancelar el pedido. Intenta de nuevo en un momento.' },
      { status: 500 }
    );
  }
}
