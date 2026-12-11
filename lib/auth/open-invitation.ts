import type { SupabaseClient } from '@supabase/supabase-js';
import { generateInviteLink } from './invite-link';
import {
  INVITATION_STATE_MESSAGE,
  invitationLinkState,
  maskEmail,
  type InvitationLinkState,
} from './invitation-link-rules';

export interface InvitationPreview {
  state: InvitationLinkState;
  /** Para el estado que no es `vigente`, qué hacer. */
  message: string | null;
  /** Solo si está vigente: a qué la invitaron. */
  storeName: string | null;
  marketplaceName: string | null;
  invitationType: string | null;
  roleLabel: string | null;
  email: string | null;
}

async function readInvitation(service: SupabaseClient<any>, token: string) {
  const { data: invite } = await service
    .from('invitations')
    .select('id, email, role, invitation_type, expires_at, accepted_at, stores ( name ), marketplaces ( name )')
    .eq('token', token)
    .maybeSingle();
  if (!invite) return { invite: null, hasProfile: false };

  // `in` y no `ilike`: un `_` del correo sería comodín y podría encontrar a otra persona.
  const { data: perfil } = await service
    .from('profiles')
    .select('id')
    .in('email', [...new Set([invite.email, invite.email.toLowerCase()])])
    .limit(1)
    .maybeSingle();
  return { invite, hasProfile: !!perfil };
}

/** Lo que ve la persona antes de aceptar: a qué la invitaron, o por qué el enlace ya no sirve. */
export async function loadInvitationPreview(service: SupabaseClient<any>, token: string): Promise<InvitationPreview> {
  const { invite, hasProfile } = await readInvitation(service, token);
  const state = invitationLinkState({ invite, hasProfile, now: new Date() });
  if (state !== 'vigente' || !invite) {
    return { state, message: state === 'vigente' ? null : INVITATION_STATE_MESSAGE[state], storeName: null, marketplaceName: null, invitationType: null, roleLabel: null, email: null };
  }

  const { data: rol } = await service.from('roles').select('label').eq('id', invite.role).maybeSingle();
  return {
    state,
    message: null,
    storeName: (invite as any).stores?.name ?? null,
    marketplaceName: (invite as any).marketplaces?.name ?? null,
    invitationType: invite.invitation_type,
    roleLabel: rol?.label ?? null,
    email: maskEmail(invite.email),
  };
}

/**
 * La persona tocó «Aceptar invitación»: se genera en ese momento el enlace de
 * acceso de Supabase, que vence a la hora, y la página la lleva a él. De vuelta
 * en `/accept-invite` sigue el formulario de siempre.
 */
export async function openInvitation(
  service: SupabaseClient<any>,
  token: string,
  origin: string
): Promise<{ state: 'vigente'; actionLink: string } | { state: Exclude<InvitationLinkState, 'vigente'>; message: string }> {
  const { invite, hasProfile } = await readInvitation(service, token);
  const state = invitationLinkState({ invite, hasProfile, now: new Date() });
  if (state !== 'vigente' || !invite) {
    const s = state === 'vigente' ? 'no_existe' : state;
    return { state: s, message: INVITATION_STATE_MESSAGE[s] };
  }

  const actionLink = await generateInviteLink(service, invite.email, `${origin}/accept-invite`);
  if (!actionLink) throw new Error('No se pudo abrir la invitación. Vuelve a intentarlo en un momento.');
  return { state, actionLink };
}
