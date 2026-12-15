import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { BeneficiariosError, descargarArchivoBeneficiarios } from '@/lib/payouts/beneficiaries';

/**
 * Descarga un archivo de beneficiarios. Como el de pagos, se entrega el contenido
 * después de comprobar el permiso, no un enlace que se pueda reenviar.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'read');
    if (denied) return denied;

    const { fileName, content } = await descargarArchivoBeneficiarios(createSupabaseServiceClient(), id);
    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=us-ascii',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    if (error instanceof BeneficiariosError) return NextResponse.json({ error: error.message }, { status: 404 });
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
