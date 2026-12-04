import { describe, expect, it } from 'vitest';
import {
  apiAllowedDuringPause,
  canBypassPause,
  pageAllowedDuringPause,
  parsePauseInput,
  pauseApiMessage,
  pauseTitle,
} from './pause-rules';

const ahora = new Date('2026-12-04T15:00:00Z');

describe('parsePauseInput', () => {
  it('acepta una pausa completa', () => {
    const r = parsePauseInput(
      { reason: 'mejoras', publicMessage: '  Volvemos pronto  ', expectedBackAt: '2026-12-05T10:00:00Z', internalNote: ' x ' },
      ahora
    );
    expect(r).toEqual({
      ok: true,
      value: { reason: 'mejoras', publicMessage: 'Volvemos pronto', expectedBackAt: '2026-12-05T10:00:00.000Z', internalNote: 'x' },
    });
  });

  it('la fecha de regreso y la nota son opcionales', () => {
    const r = parsePauseInput({ reason: 'fraude', publicMessage: 'Pausa', expectedBackAt: '' }, ahora);
    expect(r).toEqual({ ok: true, value: { reason: 'fraude', publicMessage: 'Pausa', expectedBackAt: null, internalNote: null } });
  });

  it('exige un motivo conocido', () => {
    expect(parsePauseInput({ reason: 'porque si', publicMessage: 'x' }, ahora).ok).toBe(false);
    expect(parsePauseInput({ publicMessage: 'x' }, ahora).ok).toBe(false);
  });

  it('exige el mensaje y limita su largo', () => {
    expect(parsePauseInput({ reason: 'otro', publicMessage: '   ' }, ahora).ok).toBe(false);
    expect(parsePauseInput({ reason: 'otro', publicMessage: 'a'.repeat(401) }, ahora).ok).toBe(false);
  });

  it('la fecha de regreso tiene que ser válida y futura', () => {
    expect(parsePauseInput({ reason: 'otro', publicMessage: 'x', expectedBackAt: 'mañana' }, ahora).ok).toBe(false);
    expect(parsePauseInput({ reason: 'otro', publicMessage: 'x', expectedBackAt: '2026-12-01T00:00:00Z' }, ahora).ok).toBe(false);
  });

  it('limita el largo de la nota interna', () => {
    expect(parsePauseInput({ reason: 'otro', publicMessage: 'x', internalNote: 'a'.repeat(1001) }, ahora).ok).toBe(false);
  });
});

describe('pauseTitle', () => {
  it('no nombra el fraude ni el ataque', () => {
    expect(pauseTitle('fraude')).toBe('Pausa temporal de la plataforma');
    expect(pauseTitle('ciberataque')).toBe('Pausa temporal de la plataforma');
    expect(pauseTitle(null)).toBe('Pausa temporal de la plataforma');
  });

  it('dice si son mejoras o vacaciones', () => {
    expect(pauseTitle('mejoras')).toBe('Estamos mejorando MercaMesa');
    expect(pauseTitle('vacaciones')).toBe('MercaMesa está de descanso');
  });
});

describe('apiAllowedDuringPause', () => {
  it.each([
    '/api/auth/login',
    '/api/auth/verify-login-code',
    '/api/auth/logout',
    '/api/zonapagos-callback',
    '/api/zonapagos-token-notify',
    '/api/pibox/webhook',
    '/api/cron/payouts',
    '/api/meteor/avisos',
    '/api/platform/status',
    '/api/mcp',
  ])('deja pasar %s', (ruta) => {
    expect(apiAllowedDuringPause(ruta)).toBe(true);
  });

  it.each([
    '/api/orders',
    '/api/checkout/quote',
    '/api/pibox/bookings',
    '/api/store-products/batch',
    '/api/admin/platform-status',
    '/api/mcpx',
    '/api/authx',
    '/api/auth/register-buyer',
    '/api/auth/forgot-password',
  ])('frena %s', (ruta) => {
    expect(apiAllowedDuringPause(ruta)).toBe(false);
  });
});

describe('páginas y roles', () => {
  it('solo la pantalla de pausa', () => {
    expect(pageAllowedDuringPause('/pausa')).toBe(true);
    expect(pageAllowedDuringPause('/')).toBe(false);
    expect(pageAllowedDuringPause('/stores/x')).toBe(false);
  });

  it('solo pasa el superadmin', () => {
    expect(canBypassPause('superadmin')).toBe(true);
    expect(canBypassPause('admin')).toBe(false);
    expect(canBypassPause(null)).toBe(false);
  });

  it('el mensaje de la API suma el mensaje público', () => {
    expect(pauseApiMessage('Volvemos pronto.')).toBe('MercaMesa está en pausa en este momento. Volvemos pronto.');
    expect(pauseApiMessage(null)).toBe('MercaMesa está en pausa en este momento.');
  });
});
