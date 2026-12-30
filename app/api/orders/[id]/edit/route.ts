import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { editUnpaidOrder } from '@/lib/orders/edit-unpaid-order';
import { CancelPartError } from '@/lib/orders/cancel-store-part';

/**
 * «Modificar pedido»: cancela un pedido sin pagar para que el comprador lo
 * cambie en la canasta. Los productos los pone el navegador.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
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

    await editUnpaidOrder(service, { orderId: id, buyerId: user.id });
    return NextResponse.json({ data: { ok: true } }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof CancelPartError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[orders/edit] error no controlado', error);
    return NextResponse.json(
      { error: 'No pudimos modificar el pedido. Intenta de nuevo en un momento.' },
      { status: 500 }
    );
  }
}
