/**
 * El horario semanal de una tienda: los tipos, cómo se resume y si está
 * abierta ahora. Puro, sin React: lo usan el editor y las tarjetas de
 * `components/ui/business-hours` y el MCP (`consultar_cobertura`).
 */

import { isColombianHoliday } from './colombian-holidays';

export interface BusinessHourEntry {
  day: number; // ISO weekday: 1 = Lunes ... 7 = Domingo
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export type BusinessHours = BusinessHourEntry[];

/**
 * El horario de los festivos de Colombia (`stores.holiday_hours`): uno para todos.
 * `null` es «igual que el día de la semana».
 */
export type HolidayHours = Omit<BusinessHourEntry, 'day'> | null;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidSchedule(entry: unknown): boolean {
  if (typeof entry !== 'object' || entry === null) return false;
  const e = entry as Record<string, unknown>;
  if (typeof e.is_closed !== 'boolean') return false;
  if (e.is_closed) return e.open_time == null && e.close_time == null;
  return (
    typeof e.open_time === 'string' && TIME_RE.test(e.open_time) &&
    typeof e.close_time === 'string' && TIME_RE.test(e.close_time)
  );
}

/** Siete días, uno por día ISO, cerrados sin horas o abiertos con las dos. */
export function isValidBusinessHours(value: unknown): value is BusinessHours {
  if (!Array.isArray(value) || value.length !== 7) return false;
  const seen = new Set<number>();
  return value.every((entry) => {
    const day = (entry as { day?: unknown })?.day;
    if (typeof day !== 'number' || day < 1 || day > 7 || seen.has(day)) return false;
    seen.add(day);
    return isValidSchedule(entry);
  });
}

/** `null` (igual que el día de la semana), cerrado, o un horario con las dos horas. */
export function isValidHolidayHours(value: unknown): value is HolidayHours {
  return value === null || isValidSchedule(value);
}

/** «Cerrado» o «09:00 – 14:00», para el resumen. */
export function holidayHoursLabel(h: NonNullable<HolidayHours>): string {
  return h.is_closed ? 'Cerrado' : `${hhmm(h.open_time)} – ${hhmm(h.close_time)}`;
}

export const DAY_LABELS: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

/** Un tramo de días seguidos con el mismo horario: «Lunes a sábado · 08:00 – 18:00». */
export interface HoursGroup {
  days: string;
  hours: string;
  isClosed: boolean;
}

/** `08:00:00` o `08:00` → `08:00`. */
function hhmm(time: string | null): string {
  return (time ?? '').slice(0, 5);
}

function schedule(entry: BusinessHourEntry): string {
  return entry.is_closed ? 'Cerrado' : `${hhmm(entry.open_time)} – ${hhmm(entry.close_time)}`;
}

function daysLabel(from: number, to: number, total: number): string {
  if (total === 7 && from === 1 && to === 7) return 'Todos los días';
  if (from === to) return DAY_LABELS[from];
  if (to === from + 1) return `${DAY_LABELS[from]} y ${DAY_LABELS[to].toLowerCase()}`;
  return `${DAY_LABELS[from]} a ${DAY_LABELS[to].toLowerCase()}`;
}

/**
 * El horario semanal dicho en pocas líneas: los días SEGUIDOS con el mismo
 * horario van juntos. Siete días iguales son una sola línea; un día distinto en
 * medio parte el tramo, porque «lunes, miércoles y viernes» se lee peor que tres
 * líneas cortas.
 */
export function summarizeWeeklyHours(hours: BusinessHours): HoursGroup[] {
  const days = [...hours].sort((a, b) => a.day - b.day);
  const groups: HoursGroup[] = [];

  let start = 0;
  for (let i = 1; i <= days.length; i++) {
    if (i < days.length && schedule(days[i]) === schedule(days[start])) continue;

    const first = days[start];
    const last = days[i - 1];
    groups.push({
      days: daysLabel(first.day, last.day, days.length),
      hours: schedule(first),
      isClosed: first.is_closed,
    });
    start = i;
  }

  return groups;
}

export interface OpenStatus {
  isOpen: boolean;
  /** «Abierta · cierra a las 18:00» o «Cerrada · abre mañana a las 08:00». */
  label: string;
}

function minutes(time: string | null): number {
  const [h, m] = hhmm(time).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Fecha, día ISO y minutos del día en Colombia, sin depender de la zona del navegador. */
function nowInBogota(now: Date): { date: string; day: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    day: WEEKDAYS[get('weekday')] ?? 1,
    minute: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

/** `YYYY-MM-DD` más `n` días. */
function plusDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Si la tienda está abierta ahora según su horario, en hora de Colombia.
 *
 * La insignia «Abierta» salía de `stores.is_active`, que dice si la tienda está
 * habilitada en la plataforma, no si atiende: marcaba «Abierta» un domingo a
 * medianoche.
 *
 * Con `holidayHours`, un festivo de Colombia usa ese horario en vez del de su día
 * de la semana. Sin él (o con `null`), los festivos son un día cualquiera.
 */
export function openStatus(hours: BusinessHours, now: Date = new Date(), holidayHours: HolidayHours = null): OpenStatus {
  const byDay = new Map(hours.map((h) => [h.day, h]));
  const { date, day, minute } = nowInBogota(now);

  /** El horario que rige `offset` días después de hoy, y si es por festivo. */
  const scheduleFor = (offset: number) => {
    const weekday = ((day - 1 + offset) % 7) + 1;
    if (holidayHours && isColombianHoliday(plusDays(date, offset))) {
      return { entry: { ...holidayHours, day: weekday }, holiday: true };
    }
    return { entry: byDay.get(weekday), holiday: false };
  };

  const { entry: today, holiday: todayIsHoliday } = scheduleFor(0);
  if (today && !today.is_closed) {
    const open = minutes(today.open_time);
    // Un cierre igual o anterior a la apertura se lee como «hasta medianoche».
    const close = minutes(today.close_time) > open ? minutes(today.close_time) : 24 * 60;

    if (minute >= open && minute < close) {
      const festivo = todayIsHoliday ? 'horario de festivo, ' : '';
      return { isOpen: true, label: `Abierta · ${festivo}cierra a las ${hhmm(today.close_time)}` };
    }
    if (minute < open) {
      const festivo = todayIsHoliday ? ' (festivo)' : '';
      return { isOpen: false, label: `Cerrada · abre hoy${festivo} a las ${hhmm(today.open_time)}` };
    }
  }

  const cerrada = todayIsHoliday && today?.is_closed ? 'Cerrada por festivo' : 'Cerrada';
  for (let offset = 1; offset <= 7; offset++) {
    const { entry: next, holiday } = scheduleFor(offset);
    if (next && !next.is_closed) {
      const when = offset === 1 ? 'mañana' : `el ${DAY_LABELS[next.day].toLowerCase()}`;
      const festivo = holiday ? ' (festivo)' : '';
      return { isOpen: false, label: `${cerrada} · abre ${when}${festivo} a las ${hhmm(next.open_time)}` };
    }
  }

  return { isOpen: false, label: cerrada };
}
