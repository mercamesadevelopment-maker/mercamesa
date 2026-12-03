/**
 * Los festivos de Colombia de un año, calculados (Ley 51 de 1983, «Ley Emiliani»):
 *
 * - fijos: 1 ene, 1 may, 20 jul, 7 ago, 8 dic, 25 dic;
 * - trasladables al lunes siguiente (si no caen en lunes): 6 ene, 19 mar, 29 jun,
 *   15 ago, 12 oct, 1 nov, 11 nov;
 * - según la Pascua: Jueves y Viernes Santo, y Ascensión, Corpus Christi y
 *   Sagrado Corazón, trasladados al lunes.
 *
 * Las fechas son `YYYY-MM-DD` del calendario, sin hora: quien pregunta por «hoy»
 * pasa la fecha en hora de Colombia.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);

/** El lunes siguiente, o el mismo día si ya es lunes. */
function nextMonday(d: Date): Date {
  const dow = d.getUTCDay(); // 0 domingo … 6 sábado
  return addDays(d, (8 - dow) % 7);
}

/** Domingo de Pascua (algoritmo anónimo gregoriano, Meeus/Jones/Butcher). */
function easterSunday(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month, day);
}

const cache = new Map<number, Set<string>>();

/** Los festivos del año, ordenados, como `YYYY-MM-DD`. */
export function colombianHolidays(year: number): string[] {
  return [...holidaySet(year)].sort();
}

function holidaySet(year: number): Set<string> {
  const cached = cache.get(year);
  if (cached) return cached;

  const fijos = [[1, 1], [5, 1], [7, 20], [8, 7], [12, 8], [12, 25]].map(([m, d]) => utc(year, m, d));
  const emiliani = [[1, 6], [3, 19], [6, 29], [8, 15], [10, 12], [11, 1], [11, 11]].map(([m, d]) =>
    nextMonday(utc(year, m, d))
  );
  const pascua = easterSunday(year);
  const religiosos = [
    addDays(pascua, -3), // Jueves Santo
    addDays(pascua, -2), // Viernes Santo
    nextMonday(addDays(pascua, 39)), // Ascensión
    nextMonday(addDays(pascua, 60)), // Corpus Christi
    nextMonday(addDays(pascua, 68)), // Sagrado Corazón
  ];

  const set = new Set([...fijos, ...emiliani, ...religiosos].map(iso));
  cache.set(year, set);
  return set;
}

/** Si la fecha (`YYYY-MM-DD`) es festivo en Colombia. */
export function isColombianHoliday(date: string): boolean {
  const year = Number(date.slice(0, 4));
  return Number.isFinite(year) && holidaySet(year).has(date.slice(0, 10));
}
