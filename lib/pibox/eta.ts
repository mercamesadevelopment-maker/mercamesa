/**
 * El tiempo estimado del domicilio.
 *
 * Pibox lo da al cotizar (`estimate_arrival` de `/bookings/eta`, en
 * milisegundos). La documentación no dice qué cuenta; por las cifras es el
 * recorrido del comercio al comprador, sin buscar conductor ni preparar. Por
 * eso se muestra siempre aproximado y «desde que sale del comercio».
 */

import { fromSubUnits } from './constants';
import type { PiboxEtaResponse } from './types';

const PASO_MINUTOS = 5;

/** Milisegundos de Pibox a minutos: hacia arriba, de 5 en 5, mínimo 5. `null` si no sirve. */
export function etaMinutes(ms: number | null | undefined): number | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  return Math.max(PASO_MINUTOS, Math.ceil(ms / 60_000 / PASO_MINUTOS) * PASO_MINUTOS);
}

/** «unos 15 min». */
export function etaLabel(minutes: number): string {
  return `unos ${minutes} min`;
}

/** La hora en que debería llegar (ISO): la recogida más el recorrido. */
export function arrivalAt(pickedUpAt: string | null | undefined, minutes: number | null | undefined): string | null {
  if (!pickedUpAt || !minutes) return null;
  const desde = new Date(pickedUpAt).getTime();
  if (!Number.isFinite(desde)) return null;
  return new Date(desde + minutes * 60_000).toISOString();
}

/** Una hora ISO como la ve la gente en Colombia: «3:40 p. m.». */
export function clockLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Bogota',
  });
}

/**
 * Lo que sirve de una cotización de Pibox: la tarifa en pesos (`null` si no es
 * un valor cobrable) y los minutos (`null` si no vinieron). El tiempo nunca
 * invalida la tarifa: sin él, se cobra igual y no se muestra.
 */
export function readEtaResponse(eta: Partial<PiboxEtaResponse> | null | undefined): {
  fare: number | null;
  etaMinutes: number | null;
} {
  const fare = fromSubUnits(eta?.fare?.subunits);
  return {
    fare: fare !== null && Number.isFinite(fare) && fare > 0 ? fare : null,
    etaMinutes: etaMinutes(eta?.estimate_arrival),
  };
}
