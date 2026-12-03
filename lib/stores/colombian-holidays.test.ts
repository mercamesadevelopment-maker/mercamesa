import { describe, expect, it } from 'vitest';
import { colombianHolidays, isColombianHoliday } from './colombian-holidays';

describe('festivos de Colombia', () => {
  it('2026, la lista oficial', () => {
    expect(colombianHolidays(2026)).toEqual([
      '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01',
      '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07',
      '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25',
    ]);
  });

  it('2027, la lista oficial', () => {
    expect(colombianHolidays(2027)).toEqual([
      '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-01',
      '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05', '2027-07-20', '2027-08-07',
      '2027-08-16', '2027-10-18', '2027-11-01', '2027-11-15', '2027-12-08', '2027-12-25',
    ]);
  });

  it('pregunta por una fecha', () => {
    expect(isColombianHoliday('2026-12-08')).toBe(true);
    expect(isColombianHoliday('2026-12-07')).toBe(false);
    // Un trasladable que ya cae en lunes se queda ahí: 12 de octubre de 2026 es lunes.
    expect(isColombianHoliday('2026-10-12')).toBe(true);
  });
});
