/**
 * Las dos llamadas de la página de aceptar invitación.
 *
 * La sesión va en `Authorization: Bearer` además de la cookie: hay navegadores
 * (el de Gmail por dentro, por ejemplo) que no la conservan entre que se abre el
 * enlace y se envía el formulario.
 */

const RUTA = '/api/auth/accept-invite';

function conSesion(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export interface InvitationInfo {
  authenticated: boolean;
  email?: string;
  hasInvite?: boolean;
  invitationType?: string | null;
  roleLabel?: string | null;
  storeName?: string;
  marketplaceName?: string | null;
}

export async function getInvitation(token: string | null): Promise<InvitationInfo> {
  const res = await fetch(RUTA, { headers: conSesion(token) });
  const json = await res.json().catch(() => ({}));
  return res.ok ? (json as InvitationInfo) : { authenticated: false };
}

export async function acceptInvitation(
  token: string | null,
  body: Record<string, unknown>
): Promise<{ redirectUrl: string | null }> {
  const res = await fetch(RUTA, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...conSesion(token) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Error al completar el registro.');
  return { redirectUrl: json.redirectUrl ?? null };
}

/** A qué invitaron a la persona, o por qué el enlace ya no sirve (`lib/auth/open-invitation.ts`). */
export interface InvitationPreview {
  state: 'vigente' | 'no_existe' | 'vencida' | 'aceptada' | 'ya_tiene_cuenta';
  message: string | null;
  storeName: string | null;
  marketplaceName: string | null;
  invitationType: string | null;
  roleLabel: string | null;
  email: string | null;
}

const enlace = (token: string) => `/api/auth/invitations/${encodeURIComponent(token)}`;

export async function previewInvitation(token: string): Promise<InvitationPreview> {
  const res = await fetch(enlace(token));
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'No pudimos leer la invitación.');
  return json.data as InvitationPreview;
}

/** Genera el enlace de acceso: o el enlace, o por qué ya no sirve. */
export async function openInvitationLink(
  token: string
): Promise<{ actionLink: string } | { message: string }> {
  const res = await fetch(enlace(token), { method: 'POST' });
  const json = await res.json().catch(() => ({}));
  if (json.data?.actionLink) return { actionLink: json.data.actionLink };
  if (json.data?.message) return { message: json.data.message };
  throw new Error(json.error || 'No se pudo abrir la invitación. Vuelve a intentarlo.');
}
