import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DURACION_TOKEN_SEGUNDOS, firmarTokenDelChat } from './token';
import { widgetDelRol } from './widget';

const ahora = 1_800_000_000;
const usuario = { id: 'u-1', nombre: 'Ana Pérez', email: 'ana@x.com', telefono: '3001234567' };

function partes(jwt: string) {
  const [c, d, f] = jwt.split('.');
  return {
    cabecera: JSON.parse(Buffer.from(c, 'base64url').toString()),
    datos: JSON.parse(Buffer.from(d, 'base64url').toString()),
    firmado: `${c}.${d}`,
    firma: f,
  };
}

describe('firmarTokenDelChat', () => {
  const jwt = firmarTokenDelChat({ widget: 'compradores', token: 'wgt_live_c', secreto: 's3creto', usuario, ahora });

  it('es un JWT HS256 que se comprueba con el mismo secreto', () => {
    const p = partes(jwt);
    expect(p.cabecera).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(createHmac('sha256', 's3creto').update(p.firmado).digest('base64url')).toBe(p.firma);
    expect(createHmac('sha256', 'otro').update(p.firmado).digest('base64url')).not.toBe(p.firma);
  });

  it('lleva quién es, para qué widget y por cuánto tiempo', () => {
    expect(partes(jwt).datos).toEqual({
      sub: 'u-1',
      aud: 'wgt_live_c',
      iat: ahora,
      exp: ahora + DURACION_TOKEN_SEGUNDOS,
      role: 'comprador',
      name: 'Ana Pérez',
      email: 'ana@x.com',
      phone: '+573001234567',
    });
    expect(DURACION_TOKEN_SEGUNDOS).toBe(600);
  });

  it('el de comercios dice comercio y lleva su token en aud', () => {
    const d = partes(firmarTokenDelChat({ widget: 'comercios', token: 'wgt_live_t', secreto: 's', usuario, ahora })).datos;
    expect(d.aud).toBe('wgt_live_t');
    expect(d.role).toBe('comercio');
  });

  it('lo que no hay no se manda', () => {
    const d = partes(firmarTokenDelChat({ widget: 'compradores', token: 't', secreto: 's', usuario: { id: 'u-2', telefono: 'abc' }, ahora })).datos;
    expect(d).not.toHaveProperty('name');
    expect(d).not.toHaveProperty('email');
    expect(d).not.toHaveProperty('phone');
  });
});

describe('widgetDelRol', () => {
  it('compradores, comercios y nadie más', () => {
    expect(widgetDelRol('retail')).toBe('compradores');
    expect(widgetDelRol('wholesale')).toBe('compradores');
    expect(widgetDelRol('provider')).toBe('comercios');
    for (const r of ['admin', 'runner', 'logistics', 'accountant'] as const) expect(widgetDelRol(r)).toBeNull();
    expect(widgetDelRol(null)).toBeNull();
  });
});
