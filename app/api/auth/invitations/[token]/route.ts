import { NextResponse } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { loadInvitationPreview, openInvitation } from '@/lib/auth/open-invitation';

/**
 * El enlace propio de una invitación (`/accept-invite?invitacion=<token>`). Sin
 * sesión: el token es aleatorio y solo lo tiene quien recibió el correo.
 *
 * `GET` muestra a qué la invitaron; `POST` genera el enlace de Supabase. Es `POST`
 * para que el filtro de un correo (Outlook abre los enlaces antes que la persona)
 * no gaste nada al pasar.
 */
type Params = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const preview = await loadInvitationPreview(createSupabaseServiceClient(), token);
    return NextResponse.json({ data: preview }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const origin = request.headers.get('origin') || new URL(request.url).origin;
    const r = await openInvitation(createSupabaseServiceClient(), token, origin);
    return NextResponse.json({ data: r }, { status: r.state === 'vigente' ? 200 : 409 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
