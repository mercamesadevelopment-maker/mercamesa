import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';

/**
 * El saldo a favor de un usuario, para el diálogo de «Suprimir datos»: con saldo,
 * primero hay que registrar la devolución del dinero. Mismo permiso que suprimir.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'users', 'delete', 'No tienes permisos para ver esto');
    if (denied) return denied;

    const { data, error } = await createSupabaseServiceClient().rpc('buyer_credit_balance', { p_buyer: id });
    if (error) throw error;
    return NextResponse.json({ data: { balance: Number(data ?? 0) } });
  } catch (error) {
    console.error('admin/users/credit GET', error);
    return NextResponse.json({ error: 'No se pudo leer el saldo.' }, { status: 500 });
  }
}
