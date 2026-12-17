import { describe, expect, it } from 'vitest';
import { arrivalAt, clockLabel, etaLabel, etaMinutes, readEtaResponse } from './eta';

describe('etaMinutes', () => {
  it('pasa los milisegundos de Pibox a minutos de 5 en 5, hacia arriba', () => {
    expect(etaMinutes(835940)).toBe(15); // el ejemplo de la documentación: ~13,9 min
    expect(etaMinutes(20 * 60_000)).toBe(20);
    expect(etaMinutes(20 * 60_000 + 1)).toBe(25);
  });

  it('un recorrido muy corto queda en 5 minutos', () => {
    expect(etaMinutes(30_000)).toBe(5);
  });

  it('sin dato útil no hay tiempo', () => {
    expect(etaMinutes(null)).toBeNull();
    expect(etaMinutes(undefined)).toBeNull();
    expect(etaMinutes(0)).toBeNull();
    expect(etaMinutes(-5)).toBeNull();
    expect(etaMinutes(Number.NaN)).toBeNull();
  });
});

describe('etaLabel', () => {
  it('dice el tiempo como aproximado', () => {
    expect(etaLabel(15)).toBe('unos 15 min');
  });
});

describe('arrivalAt y clockLabel', () => {
  it('suma el recorrido a la recogida', () => {
    expect(arrivalAt('2026-12-17T20:25:00Z', 15)).toBe('2026-12-17T20:40:00.000Z');
  });

  it('sin recogida o sin tiempo no hay hora', () => {
    expect(arrivalAt(null, 15)).toBeNull();
    expect(arrivalAt('2026-12-17T20:25:00Z', null)).toBeNull();
  });

  it('la hora sale en Colombia, sin depender de la zona del servidor', () => {
    // 20:40 UTC son las 3:40 de la tarde en Bogotá.
    expect(clockLabel('2026-12-17T20:40:00.000Z').replace(/\s/g, ' ')).toMatch(/^3:40 p\.?\s?m\.?$/);
  });
});

describe('readEtaResponse', () => {
  it('lee la tarifa y el tiempo de la respuesta de /bookings/eta', () => {
    expect(readEtaResponse({ fare: { subunits: 490000, iso: 'COP' }, estimate_arrival: 835940 })).toEqual({
      fare: 4900,
      etaMinutes: 15,
    });
  });

  it('sin tiempo, la tarifa sale igual', () => {
    expect(readEtaResponse({ fare: { subunits: 490000, iso: 'COP' } })).toEqual({ fare: 4900, etaMinutes: null });
  });

  it('una tarifa en cero no es cobrable', () => {
    expect(readEtaResponse({ fare: { subunits: 0, iso: 'COP' }, estimate_arrival: 835940 }).fare).toBeNull();
  });
});
