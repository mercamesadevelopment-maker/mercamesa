import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { revertPriceChange } from '@/lib/store-products/price-history';

/** Deshace un cambio de precio: el campo vuelve a lo que tenía antes. */
export async function POST(_request: Request, { params }: { params: Promise<{ changeId: string }> }) {
  try {
    const { changeId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const result = await revertPriceChange(supabase, createSupabaseServiceClient(), user.id, changeId);
    switch (result.status) {
      case 'ok':
        return NextResponse.json({ ok: true }, { status: 200 });
      case 'not_found':
        return NextResponse.json({ error: 'Ese cambio no existe.' }, { status: 404 });
      case 'forbidden':
        return NextResponse.json({ error: 'No tienes permisos sobre este comercio.' }, { status: 403 });
      case 'conflict':
        return NextResponse.json({ error: result.message }, { status: 409 });
      case 'invalid':
        return NextResponse.json({ error: result.message }, { status: 400 });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
