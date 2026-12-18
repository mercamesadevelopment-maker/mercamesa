import type { MeteorChatWidget } from '@/lib/env';

/**
 * Pide el token del usuario para el chat de Carolina. Lo llama el widget de
 * Meteor cada vez que necesita uno: no se guarda. Sin sesión (o sin permiso
 * para ese chat) devuelve `null` y el chat no aparece.
 */
export async function fetchChatToken(widget: MeteorChatWidget): Promise<string | null> {
  try {
    const res = await fetch(`/api/chat-carolina/${widget}`, { credentials: 'include', cache: 'no-store' });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}
