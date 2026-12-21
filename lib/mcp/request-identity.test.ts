import { beforeEach, describe, expect, it, vi } from 'vitest';
import { identityFromHeaders, runWithRequestIdentity, verifiedUserId } from './request-identity';
import { ok } from './result';

const identidad = vi.hoisted(() => ({
  identifyById: vi.fn(),
  identifyByPhone: vi.fn(),
}));
vi.mock('./identity', async (original) => ({ ...(await original<typeof import('./identity')>()), ...identidad }));
vi.mock('@/lib/supabase/service', () => ({ createSupabaseServiceClient: () => ({}) }));

const { asBuyer } = await import('./buyer');
const { identifyById } = await vi.importActual<typeof import('./identity')>('./identity');

const usuario = (userId: string) => ({ ok: true, user: { userId, fullName: userId, role: 'buyer', stores: [], marketplaces: [] } });

describe('identityFromHeaders', () => {
  it('lee el usuario verificado y el teléfono de Meteor', () => {
    const h = new Headers({ 'X-Meteor-Verified-User': ' u-1 ', 'X-Meteor-Contact-Phone': '573001234567' });
    expect(identityFromHeaders(h)).toEqual({ verifiedUserId: 'u-1', contactPhone: '573001234567' });
  });

  it('sin cabeceras, o con un id vacío o demasiado largo, no hay usuario verificado', () => {
    expect(identityFromHeaders(new Headers()).verifiedUserId).toBeNull();
    expect(identityFromHeaders(new Headers({ 'X-Meteor-Verified-User': '  ' })).verifiedUserId).toBeNull();
    expect(identityFromHeaders(new Headers({ 'X-Meteor-Verified-User': 'x'.repeat(201) })).verifiedUserId).toBeNull();
  });

  it('el id vale solo dentro de su petición', async () => {
    expect(verifiedUserId()).toBeNull();
    const dentro = await runWithRequestIdentity({ verifiedUserId: 'u-1', contactPhone: null }, async () => {
      await new Promise((r) => setTimeout(r, 1));
      return verifiedUserId();
    });
    expect(dentro).toBe('u-1');
    expect(verifiedUserId()).toBeNull();
  });
});

describe('asBuyer', () => {
  beforeEach(() => {
    identidad.identifyById.mockReset().mockImplementation(async (_s, id) => usuario(`por-id:${id}`));
    identidad.identifyByPhone.mockReset().mockImplementation(async (_s, tel) => usuario(`por-telefono:${tel}`));
  });
  const quien = () => async ({ user }: { user: { userId: string } }) => ok({ quien: user.userId });

  it('desde el chat web identifica por el id firmado, aunque Carolina mande el teléfono de otro', async () => {
    const r = await runWithRequestIdentity({ verifiedUserId: 'u-1', contactPhone: null }, () => asBuyer('3009999999', quien()));
    expect(JSON.stringify(r)).toContain('por-id:u-1');
    expect(identidad.identifyByPhone).not.toHaveBeenCalled();
  });

  it('por WhatsApp, como siempre: por el teléfono', async () => {
    const r = await asBuyer('3001112233', quien());
    expect(JSON.stringify(r)).toContain('por-telefono:3001112233');
    expect(identidad.identifyById).not.toHaveBeenCalled();
  });
});

describe('identifyById', () => {
  const servicio = (perfil: unknown) => {
    const consulta: any = {
      select: () => consulta,
      eq: () => consulta,
      maybeSingle: async () => ({ data: perfil, error: null }),
      then: (r: (v: unknown) => void) => r({ data: [], error: null }),
    };
    return { from: () => consulta } as any;
  };

  it('una cuenta activa queda identificada sin teléfono verificado', async () => {
    const r = await identifyById(servicio({ id: 'u-1', full_name: 'Ana', roles: { name: 'buyer' } }), 'u-1');
    expect(r).toEqual({ ok: true, user: { userId: 'u-1', fullName: 'Ana', role: 'buyer', stores: [], marketplaces: [] } });
  });

  it('sin cuenta activa con ese id no identifica a nadie', async () => {
    expect(await identifyById(servicio(null), 'u-x')).toMatchObject({ ok: false, code: 'NO_IDENTIFICADO' });
  });
});
