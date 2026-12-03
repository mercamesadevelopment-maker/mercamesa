import { describe, expect, it } from 'vitest';
import { debeMostrarRecordatorio } from './stock-reminder';
import { bogotaToday } from '@/lib/accounting/logistics-report';

describe('debeMostrarRecordatorio', () => {
  it('sale al primer ingreso del día', () => {
    expect(debeMostrarRecordatorio(true, null, '2026-12-03')).toBe(true);
    expect(debeMostrarRecordatorio(true, '2026-12-02', '2026-12-03')).toBe(true);
  });

  it('no sale dos veces el mismo día, aunque vuelva a entrar', () => {
    expect(debeMostrarRecordatorio(true, '2026-12-03', '2026-12-03')).toBe(false);
  });

  it('no sale al recargar el tablero sin haber iniciado sesión', () => {
    expect(debeMostrarRecordatorio(false, null, '2026-12-03')).toBe(false);
  });

  it('el día cambia a medianoche de Colombia, no de UTC', () => {
    // 3 de diciembre a las 23:00 en Colombia = 4 de diciembre 04:00 UTC.
    expect(bogotaToday(new Date('2026-12-04T04:00:00Z'))).toBe('2026-12-03');
    expect(bogotaToday(new Date('2026-12-04T05:00:00Z'))).toBe('2026-12-04');
  });
});
