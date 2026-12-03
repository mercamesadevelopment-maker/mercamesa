import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { loadPriceHistory } from '@/lib/store-products/price-history';

/** Historial de precios del producto: el tendero de la tienda, el admin o el superadmin. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const result = await loadPriceHistory(supabase, createSupabaseServiceClient(), user.id, id);
    if (result.status === 'not_found') return NextResponse.json({ error: 'Producto no encontrado.' }, { status: 404 });
    if (result.status === 'forbidden') {
      return NextResponse.json({ error: 'No tienes permisos sobre este comercio.' }, { status: 403 });
    }
    return NextResponse.json({ changes: result.changes, current: result.current }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
