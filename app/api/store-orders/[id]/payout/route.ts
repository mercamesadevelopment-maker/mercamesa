import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { canManageStore } from '@/lib/auth/can-manage-store';
import { loadOrderPayoutStatus } from '@/lib/payouts/order-payout-status';

/**
 * Si a la tienda ya se le pagó esta parte. Solo para la tienda, el admin y el
 * superadmin: a cualquier otro (el comprador) se le responde como si no existiera.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const service = createSupabaseServiceClient();
    const { data: parte } = await service.from('store_orders').select('store_id').eq('id', id).maybeSingle();
    if (!parte || !(await canManageStore(service, parte.store_id, user.id))) {
      return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    }

    return NextResponse.json({ data: await loadOrderPayoutStatus(service, id) }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
