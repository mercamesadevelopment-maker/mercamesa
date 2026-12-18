import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { validarVentana } from '@/lib/orders/address-change-rules';

/**
 * Los minutos para cambiar la dirección de un pedido pagado, con su histórico.
 * La tabla no tiene políticas: se lee y escribe con el cliente de servicio
 * después de comprobar el permiso con la sesión.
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

export async function GET() {
  try {
    const { denied } = await autorizar('read');
    if (denied) return denied;

    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
    const { data, error } = await service
      .from('address_change_settings_history')
      .select('*, profiles ( full_name )')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('address-change-settings: no se pudo leer', error);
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
    const windowMinutes = Number(body.windowMinutes);
    const invalido = validarVentana(windowMinutes);
    if (invalido) return NextResponse.json({ error: invalido }, { status: 400 });

    const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
    const { data, error } = await service
      .from('address_change_settings_history')
      .insert({
        window_minutes: windowMinutes,
        notes: body.notes ? String(body.notes).trim() : null,
        changed_by: user.id,
      })
      .select('*, profiles ( full_name )')
      .single();

    if (error) {
      console.error('address-change-settings: no se pudo guardar', error);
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
    windowMinutes: row.window_minutes,
    notes: row.notes,
    createdAt: row.created_at,
    changedByName: row.profiles?.full_name ?? null,
  };
}
