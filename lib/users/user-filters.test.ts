import { describe, expect, it } from 'vitest';
import { matchesPhoneFilter } from './user-filters';

const base = { phone: '3001234567', phoneVerifiedAt: null, anonymizedAt: null };
const verificado = { ...base, phoneVerifiedAt: '2026-12-01T00:00:00Z' };
const sinTelefono = { ...base, phone: null };
const soloEspacios = { ...base, phone: '   ' };
const eliminado = { ...base, anonymizedAt: '2026-12-01T00:00:00Z' };

describe('matchesPhoneFilter', () => {
  it('sin filtro deja a todos, también al eliminado', () => {
    for (const u of [base, verificado, sinTelefono, eliminado]) expect(matchesPhoneFilter(u, '')).toBe(true);
  });

  it('verificado: con teléfono y la marca', () => {
    expect(matchesPhoneFilter(verificado, 'verificado')).toBe(true);
    expect(matchesPhoneFilter(base, 'verificado')).toBe(false);
  });

  it('sin verificar: con teléfono y sin la marca', () => {
    expect(matchesPhoneFilter(base, 'sin_verificar')).toBe(true);
    expect(matchesPhoneFilter(verificado, 'sin_verificar')).toBe(false);
    expect(matchesPhoneFilter(sinTelefono, 'sin_verificar')).toBe(false);
  });

  it('sin teléfono, aunque tenga solo espacios', () => {
    expect(matchesPhoneFilter(sinTelefono, 'sin_telefono')).toBe(true);
    expect(matchesPhoneFilter(soloEspacios, 'sin_telefono')).toBe(true);
    expect(matchesPhoneFilter(base, 'sin_telefono')).toBe(false);
  });

  it('un eliminado no sale en ningún filtro', () => {
    for (const f of ['verificado', 'sin_verificar', 'sin_telefono'] as const) {
      expect(matchesPhoneFilter(eliminado, f)).toBe(false);
      expect(matchesPhoneFilter({ ...eliminado, phone: null }, f)).toBe(false);
    }
  });
});
