import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { BankAccountReviewError } from '@/lib/payouts/bank-account-review';
import { MarkPaidError } from '@/lib/payouts/mark-paid';
import { markTestFailed } from '@/lib/payouts/mark-test-failed';

/** El pago de prueba de esta línea no llegó: se marca fallido y se le pide al comercio corregir la cuenta. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'update', 'No tienes permisos para marcar pagos');
    if (denied) return denied;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    await markTestFailed(supabase, createSupabaseServiceClient(), id, user.id);
    return NextResponse.json({ data: { ok: true } }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof MarkPaidError || error instanceof BankAccountReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
