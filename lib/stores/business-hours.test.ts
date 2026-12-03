import { describe, expect, it } from 'vitest';
import {
  holidayHoursLabel,
  isValidBusinessHours,
  isValidHolidayHours,
  openStatus,
  type BusinessHours,
} from './business-hours';

// Lunes a sábado 08:00–18:00, domingo cerrado.
const semana: BusinessHours = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
  day,
  is_closed: day === 7,
  open_time: day === 7 ? null : '08:00',
  close_time: day === 7 ? null : '18:00',
}));
const cerrado = { is_closed: true, open_time: null, close_time: null };
const especial = { is_closed: false, open_time: '09:00', close_time: '14:00' };
// Colombia es UTC−5. El martes 8 de diciembre de 2026 es festivo.
const bogota = (fechaHora: string) => new Date(`${fechaHora}-05:00`);

describe('openStatus sin horario de festivos (como antes)', () => {
  it('abierta, antes de abrir y domingo cerrado', () => {
    expect(openStatus(semana, bogota('2026-12-03T10:00'))).toEqual({ isOpen: true, label: 'Abierto · cierra a las 18:00' });
    expect(openStatus(semana, bogota('2026-12-03T07:00')).label).toBe('Cerrado · abre hoy a las 08:00');
    expect(openStatus(semana, bogota('2026-12-06T12:00')).label).toBe('Cerrado · abre mañana a las 08:00');
  });

  it('un festivo es un día cualquiera si la tienda no tiene horario de festivos', () => {
    expect(openStatus(semana, bogota('2026-12-08T10:00')).isOpen).toBe(true);
    expect(openStatus(semana, bogota('2026-12-08T10:00'), null).isOpen).toBe(true);
  });
});

describe('openStatus con horario de festivos', () => {
  it('cerrada el festivo', () => {
    expect(openStatus(semana, bogota('2026-12-08T10:00'), cerrado)).toEqual({
      isOpen: false,
      label: 'Cerrado por festivo · abre mañana a las 08:00',
    });
  });

  it('con horario especial el festivo', () => {
    expect(openStatus(semana, bogota('2026-12-08T10:00'), especial)).toEqual({
      isOpen: true,
      label: 'Abierto · horario de festivo, cierra a las 14:00',
    });
    expect(openStatus(semana, bogota('2026-12-08T08:30'), especial).label).toBe('Cerrado · abre hoy (festivo) a las 09:00');
    expect(openStatus(semana, bogota('2026-12-08T15:00'), especial).label).toBe('Cerrado · abre mañana a las 08:00');
  });

  it('la víspera, «abre mañana» respeta el festivo', () => {
    expect(openStatus(semana, bogota('2026-12-07T20:00'), especial).label).toBe('Cerrado · abre mañana (festivo) a las 09:00');
    expect(openStatus(semana, bogota('2026-12-07T20:00'), cerrado).label).toBe('Cerrado · abre el miércoles a las 08:00');
  });

  it('un día normal no cambia', () => {
    expect(openStatus(semana, bogota('2026-12-03T10:00'), cerrado).label).toBe('Abierto · cierra a las 18:00');
  });
});

describe('validar horarios', () => {
  it('el semanal: siete días distintos, cerrados sin horas o abiertos con las dos', () => {
    expect(isValidBusinessHours(semana)).toBe(true);
    expect(isValidBusinessHours(semana.slice(0, 6))).toBe(false);
    expect(isValidBusinessHours(semana.map((d) => ({ ...d, day: 1 })))).toBe(false);
    expect(isValidBusinessHours(semana.map((d) => (d.day === 1 ? { ...d, close_time: '25:00' } : d)))).toBe(false);
  });

  it('el de festivos', () => {
    expect(isValidHolidayHours(null)).toBe(true);
    expect(isValidHolidayHours(cerrado)).toBe(true);
    expect(isValidHolidayHours(especial)).toBe(true);
    expect(isValidHolidayHours({ is_closed: false, open_time: '09:00', close_time: null })).toBe(false);
    expect(isValidHolidayHours({ is_closed: true, open_time: '09:00', close_time: '14:00' })).toBe(false);
    expect(isValidHolidayHours('cerrado')).toBe(false);
    expect(isValidHolidayHours(undefined)).toBe(false);
  });

  it('la etiqueta del resumen', () => {
    expect(holidayHoursLabel(cerrado)).toBe('Cerrado');
    expect(holidayHoursLabel(especial)).toBe('09:00 – 14:00');
  });
});
