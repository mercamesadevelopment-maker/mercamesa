/**
 * El enlace de una invitación que va en el correo es de MercaMesa
 * (`/accept-invite?invitacion=<token>`), no el de Supabase. El de Supabase vence
 * a la hora y cada reenvío anula el anterior; este vale lo que diga
 * `invitations.expires_at` (7 días) y sobrevive a los reenvíos. El de Supabase se
 * genera recién cuando la persona toca «Aceptar invitación».
 *
 * Puro, sin base.
 */

export type InvitationLinkState = 'vigente' | 'no_existe' | 'vencida' | 'aceptada' | 'ya_tiene_cuenta';

export interface InvitationForLink {
  expires_at: string;
  accepted_at: string | null;
}

export function invitationLinkState(params: {
  invite: InvitationForLink | null;
  /** El correo ya tiene perfil: completó una cuenta antes. */
  hasProfile: boolean;
  now: Date;
}): InvitationLinkState {
  const { invite, hasProfile, now } = params;
  if (!invite) return 'no_existe';
  if (invite.accepted_at) return 'aceptada';
  if (new Date(invite.expires_at).getTime() <= now.getTime()) return 'vencida';
  // El enlace de acceso iniciaría sesión en una cuenta ya completa: a esa
  // persona se le pide entrar con su contraseña.
  if (hasProfile) return 'ya_tiene_cuenta';
  return 'vigente';
}

export const INVITATION_STATE_MESSAGE: Record<Exclude<InvitationLinkState, 'vigente'>, string> = {
  no_existe: 'Esta invitación ya no existe: quizá la cancelaron. Pídele a quien te invitó que te envíe una nueva.',
  vencida: 'Esta invitación venció. Pídele a quien te invitó que te la reenvíe.',
  aceptada: 'Esta invitación ya se aceptó. Entra a MercaMesa con tu correo y contraseña.',
  ya_tiene_cuenta: 'Ya tienes una cuenta en MercaMesa. Entra con tu correo y contraseña.',
};

/** `monica@hotmail.com` → `mo***@hotmail.com`: para reconocerlo sin mostrarlo entero. */
export function maskEmail(email: string): string {
  const [usuario, dominio] = email.split('@');
  if (!dominio) return '***';
  return `${usuario.slice(0, 2)}***@${dominio}`;
}
