import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { Result } from '@/lib/shopping-lists/shopping-lists';

/** La sesión del usuario, o la respuesta 401. */
export async function withSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: 'Inicia sesión para usar tus listas.' }, { status: 401 }) };
  return { supabase, userId: user.id };
}

/** Traduce el resultado de `lib/shopping-lists` a la respuesta HTTP. */
export function respond<T>(result: Result<T>, okStatus = 200) {
  if (result.status === 'not_found') return NextResponse.json({ error: 'No encontramos esa lista.' }, { status: 404 });
  if (result.status === 'invalid') return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ data: result.data }, { status: okStatus });
}

export function serverError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Internal Server Error';
  return NextResponse.json({ error: message }, { status: 500 });
}

/** El cuerpo JSON, o `{}` si no viene o no se puede leer. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}
