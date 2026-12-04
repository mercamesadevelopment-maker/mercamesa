import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loadOrderMinimums } from '@/lib/pricing/settings';
import { loadStoreMinimums } from '@/lib/orders/load-minimums';

/** Ids de comercio que caben en una consulta; una canasta tiene muy pocos. */
const MAX_STORES = 20;

/**
 * El pedido mínimo: el de MercaMesa y, con `?stores=a,b`, el que se le exige a
 * cada uno de esos comercios. Lo usan la canasta (aviso; `POST /api/orders` es
 * el que decide) y los formularios del comercio.
 */
export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const ids = (new URL(request.url).searchParams.get('stores') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_STORES);

    const [global, porComercio] = await Promise.all([loadOrderMinimums(supabase), loadStoreMinimums(supabase, ids)]);
    return NextResponse.json({ data: { global, stores: Object.fromEntries(porComercio) } });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error interno del servidor';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
