import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { claveValida } from '@/lib/onboarding/tours';
import { guardarRecorridoVisto } from '@/lib/onboarding/seen';

/** Marca un recorrido guiado como visto (`{ clave }`). Responde la lista de vistos como quedó. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!claveValida(body?.clave)) {
    return NextResponse.json({ error: 'Recorrido desconocido' }, { status: 400 });
  }

  try {
    const vistos = await guardarRecorridoVisto(supabase, user.id, body.clave);
    return NextResponse.json({ vistos });
  } catch (err) {
    console.error('No se pudo guardar el recorrido visto:', err);
    return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
  }
}
