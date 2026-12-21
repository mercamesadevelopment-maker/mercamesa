import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { validarMaximoDeComercios } from '@/lib/offers/offer-limit';

/**
 * El máximo de comercios por pedido, con su histórico (Parametrización → Reglas
 * del pedido). La tabla solo tiene política de lectura: se escribe con el cliente
 * de servicio después de comprobar el permiso con la sesión.
 */
async function autorizar(action: 'read' | 'create') {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { user: null, denied: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
  }

  const { data: puede } = await supabase.rpc('has_permission', {
    module_key: 'system-settings',
    action_name: action,
  });
  if (!puede) {
    return {
      user: null,
      denied: NextResponse.json({ error: 'No tienes permisos para este parámetro' }, { status: 403 }),
    };
  }
  return { user, denied: null };
}

const COLUMNAS = 'id, max_stores, notes, created_at, profiles ( full_name )';

export async function GET() {
  try {
    const { denied } = await autorizar('read');
    if (denied) return denied;

    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
    const { data, error } = await service
      .from('order_store_limit_history')
      .select(COLUMNAS)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('order-store-limit: no se pudo leer', error);
      return NextResponse.json({ error: 'No se pudo cargar el parámetro.' }, { status: 500 });
    }
    return NextResponse.json({ data: (data ?? []).map(aCamello) }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { user, denied } = await autorizar('create');
    if (denied || !user) return denied!;

    const body = await request.json().catch(() => ({}));
    const maxStores = Number(body.maxStores);
    const invalido = validarMaximoDeComercios(maxStores);
    if (invalido) return NextResponse.json({ error: invalido }, { status: 400 });

    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    if (!notes) return NextResponse.json({ error: 'Escribe por qué cambia el máximo.' }, { status: 400 });

    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
    const { data, error } = await service
      .from('order_store_limit_history')
      .insert({ max_stores: maxStores, notes, changed_by: user.id })
      .select(COLUMNAS)
      .single();

    if (error) {
      console.error('order-store-limit: no se pudo guardar', error);
      return NextResponse.json({ error: 'No se pudo guardar el parámetro.' }, { status: 500 });
    }
    return NextResponse.json({ data: aCamello(data) }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function aCamello(row: any) {
  return {
    id: row.id,
    maxStores: row.max_stores,
    notes: row.notes,
    createdAt: row.created_at,
    changedByName: row.profiles?.full_name ?? null,
  };
}
