'use client';

import { useEffect, useState } from 'react';
import type { TourRect } from '../types';

const MARGEN = 8;

/** El primer `[data-tour="<objetivo>"]` que se ve: con tamaño y dentro de la ventana a lo ancho. */
function buscarVisible(objetivo: string): HTMLElement | null {
  const candidatos = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(objetivo)}"]`);
  for (const el of candidatos) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.right <= 0 || r.left >= window.innerWidth) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    return el;
  }
  return null;
}

function medir(el: HTMLElement): TourRect | null {
  const r = el.getBoundingClientRect();
  // Ya en pantalla, se recorta a la ventana (el menú es tan alto como ella).
  const top = Math.max(r.top - MARGEN, MARGEN);
  const left = Math.max(r.left - MARGEN, MARGEN);
  const bottom = Math.min(r.bottom + MARGEN, window.innerHeight - MARGEN);
  const right = Math.min(r.right + MARGEN, window.innerWidth - MARGEN);
  // Fuera de la ventana a lo alto (un drawer cerrado): se trata como ausente.
  if (bottom - top < 16 || right - left < 16) return null;
  return { top, left, width: right - left, height: bottom - top };
}

/**
 * Dónde está el elemento del paso: lo trae a la vista y lo vuelve a medir al
 * hacer scroll o cambiar el tamaño. `null` si el paso no tiene objetivo o el
 * elemento no está a la vista: el paso sale centrado.
 */
export function useTourTarget(objetivo: string | undefined, activo: boolean): TourRect | null {
  const [rect, setRect] = useState<TourRect | null>(null);

  useEffect(() => {
    if (!activo || !objetivo) {
      setRect(null);
      return;
    }
    const el = buscarVisible(objetivo);
    if (!el) {
      setRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.top < 64 || r.bottom > window.innerHeight) {
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: r.height > window.innerHeight * 0.6 ? 'start' : 'center', behavior: quieto ? 'auto' : 'smooth' });
    }

    let frame = 0;
    const actualizar = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setRect(medir(el)));
    };
    actualizar();
    window.addEventListener('scroll', actualizar, true);
    window.addEventListener('resize', actualizar);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', actualizar, true);
      window.removeEventListener('resize', actualizar);
    };
  }, [objetivo, activo]);

  return rect;
}
