import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { FlatFileError } from '@/lib/payouts/bbva-flat-file';
import { BeneficiariosError, generarArchivoBeneficiarios } from '@/lib/payouts/beneficiaries';

/** Genera el archivo de beneficiarios con las altas y bajas pendientes. */
export async function POST() {
  try {
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'update', 'No tienes permisos para inscribir beneficiarios');
    if (denied) return denied;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const r = await generarArchivoBeneficiarios(createSupabaseServiceClient(), user.id);
    return NextResponse.json(r, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof BeneficiariosError) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof FlatFileError) {
      return NextResponse.json({ error: `No se pudo armar el archivo: ${error.message}` }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
