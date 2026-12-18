import { createClient } from '@/lib/supabase/server';
import { getMeteorChatWidget, type MeteorChatWidget } from '@/lib/env';
import { resolveRoleKey } from '@/lib/auth/roles';
import { firmarTokenDelChat } from '@/lib/meteor-chat/token';
import { widgetDelRol } from '@/lib/meteor-chat/widget';

/**
 * El token del usuario para el chat de Carolina (`lib/meteor-chat/token.ts`).
 * Lo pide el widget de Meteor con `getToken()`, con la cookie de la sesión. El
 * de comercios es solo para comercios y el de compradores solo para compradores.
 * Responde el JWT en texto plano y nunca se guarda ni se registra.
 */
const SIN_CACHE = { 'Cache-Control': 'no-store' };

export async function GET(_request: Request, { params }: { params: Promise<{ widget: string }> }) {
  const { widget } = await params;
  if (widget !== 'compradores' && widget !== 'comercios') return new Response(null, { status: 404, headers: SIN_CACHE });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401, headers: SIN_CACHE });

  const { data: perfil } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, buyer_type, is_active, roles ( name )')
    .eq('id', user.id)
    .maybeSingle();
  if (!perfil || perfil.is_active === false) return new Response(null, { status: 401, headers: SIN_CACHE });

  const rol = resolveRoleKey((perfil.roles as { name?: string } | null)?.name, perfil.buyer_type);
  if (widgetDelRol(rol) !== widget) return new Response(null, { status: 403, headers: SIN_CACHE });

  const config = getMeteorChatWidget(widget as MeteorChatWidget);
  if (!config) return new Response(null, { status: 503, headers: SIN_CACHE });

  const token = firmarTokenDelChat({
    widget: widget as MeteorChatWidget,
    token: config.token,
    secreto: config.secreto,
    usuario: { id: perfil.id, nombre: perfil.full_name, email: perfil.email, telefono: perfil.phone },
    ahora: Math.floor(Date.now() / 1000),
  });
  return new Response(token, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SIN_CACHE } });
}
