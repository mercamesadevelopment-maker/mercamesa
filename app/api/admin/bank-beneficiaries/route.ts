import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { cargarResumen } from '@/lib/payouts/beneficiaries';

/** Las llaves Bre-B por inscribir y por retirar en BBVA, y los archivos generados. */
export async function GET() {
  try {
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'read');
    if (denied) return denied;

    return NextResponse.json({ data: await cargarResumen(createSupabaseServiceClient()) }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
