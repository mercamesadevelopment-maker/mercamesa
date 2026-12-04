import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { canBypassPause, parseNote, parsePauseInput, PAUSE_NOTE_MAX } from '@/lib/platform/pause-rules';
import { loadPauseHistory, pausePlatform, resumePlatform } from '@/lib/platform/platform-status';

/**
 * Apagar y encender la plataforma. Solo superadmin: se mira el rol y no el
 * permiso del módulo, porque el admin también tiene `system-settings` y con la
 * plataforma en pausa ni siquiera puede entrar.
 */
async function soloSuperadmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, denied: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };

  const { data } = await supabase.from('profiles').select('roles(name)').eq('id', user.id).maybeSingle();
  if (!canBypassPause((data as any)?.roles?.name)) {
    return {
      user: null,
      denied: NextResponse.json({ error: 'Solo el superadmin puede apagar o encender la plataforma.' }, { status: 403 }),
    };
  }
  return { user, denied: null };
}

const servicio = () => createSupabaseServiceClient() as unknown as SupabaseClient<any>;

export async function GET() {
  const { denied } = await soloSuperadmin();
  if (denied) return denied;
  try {
    return NextResponse.json({ data: await loadPauseHistory(servicio()) });
  } catch (error) {
    console.error('platform-status: no se pudo leer', error);
    return NextResponse.json({ error: 'No se pudo cargar el estado de la plataforma.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { user, denied } = await soloSuperadmin();
  if (denied || !user) return denied!;

  const body = await request.json().catch(() => ({}));
  try {
    if (body.action === 'pause') {
      const parsed = parsePauseInput(body);
      if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
      return NextResponse.json({ data: await pausePlatform(servicio(), user.id, parsed.value) }, { status: 201 });
    }
    if (body.action === 'resume') {
      const nota = parseNote(body.internalNote);
      if (nota === undefined) {
        return NextResponse.json({ error: `La nota puede tener hasta ${PAUSE_NOTE_MAX} caracteres.` }, { status: 400 });
      }
      return NextResponse.json({ data: await resumePlatform(servicio(), user.id, nota) }, { status: 201 });
    }
    return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 });
  } catch (error) {
    console.error('platform-status: no se pudo guardar', error);
    return NextResponse.json({ error: 'No se pudo cambiar el estado de la plataforma.' }, { status: 500 });
  }
}
