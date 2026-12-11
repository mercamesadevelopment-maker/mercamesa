import { describe, expect, it } from 'vitest';
import { invitationLinkState, maskEmail } from './invitation-link-rules';

const ahora = new Date('2026-12-11T15:00:00Z');
const invite = (l: Partial<{ expires_at: string; accepted_at: string | null }> = {}) => ({
  expires_at: '2026-12-18T15:00:00Z',
  accepted_at: null,
  ...l,
});

describe('el enlace propio de una invitación', () => {
  it('sirve mientras la invitación esté vigente, aunque hayan pasado horas o se haya reenviado', () => {
    // El caso del bug: el enlace de Supabase vencía a la hora; este vale los 7 días de la invitación.
    expect(invitationLinkState({ invite: invite(), hasProfile: false, now: new Date('2026-12-17T14:00:00Z') })).toBe('vigente');
  });

  it('vence con `expires_at`, no antes', () => {
    expect(invitationLinkState({ invite: invite(), hasProfile: false, now: new Date('2026-12-18T15:00:00Z') })).toBe('vencida');
    expect(invitationLinkState({ invite: invite(), hasProfile: false, now: new Date('2026-12-18T14:59:59Z') })).toBe('vigente');
  });

  it('una aceptada o cancelada ya no sirve', () => {
    expect(invitationLinkState({ invite: invite({ accepted_at: '2026-12-12' }), hasProfile: true, now: ahora })).toBe('aceptada');
    expect(invitationLinkState({ invite: null, hasProfile: false, now: ahora })).toBe('no_existe');
  });

  it('a un correo con cuenta completa no se le genera enlace de acceso', () => {
    expect(invitationLinkState({ invite: invite(), hasProfile: true, now: ahora })).toBe('ya_tiene_cuenta');
  });

  it('enmascara el correo', () => {
    expect(maskEmail('monica-57@hotmail.com')).toBe('mo***@hotmail.com');
    expect(maskEmail('sin-arroba')).toBe('***');
  });
});
