import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { BeneficiariosError, confirmarArchivoBeneficiarios } from '@/lib/payouts/beneficiaries';

/** Lo que respondió el banco al archivo: `{ result: 'inscrito' | 'rechazado' }`. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'update', 'No tienes permisos para inscribir beneficiarios');
    if (denied) return denied;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    if (body.result !== 'inscrito' && body.result !== 'rechazado') {
      return NextResponse.json({ error: 'Indica si el banco inscribió o rechazó el archivo.' }, { status: 400 });
    }

    await confirmarArchivoBeneficiarios(createSupabaseServiceClient(), id, body.result, user.id);
    return NextResponse.json({ status: body.result }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof BeneficiariosError) return NextResponse.json({ error: error.message }, { status: 409 });
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
