import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { parseMarkPaidInput } from '@/lib/payouts/mark-paid-rules';
import { markPayoutPaid, MarkPaidError } from '@/lib/payouts/mark-paid';

/**
 * Marca como pagadas órdenes de una dispersión aprobada: `{ itemIds }` o
 * `{ all: true }`. El mismo permiso que aprobarla.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const denied = await requirePermission(supabase, 'payouts', 'update', 'No tienes permisos para marcar pagos');
    if (denied) return denied;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const input = parseMarkPaidInput(await request.json().catch(() => null));
    if ('error' in input) return NextResponse.json({ error: input.error }, { status: 400 });

    const result = await markPayoutPaid(createSupabaseServiceClient(), id, input, user.id);
    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof MarkPaidError) return NextResponse.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
