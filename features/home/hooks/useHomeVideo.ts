'use client';

import { useCallback, useRef, useState } from 'react';
import { useMediaQuery } from '@/features/layout/hooks/use-media-query';

/**
 * Los videos de la página de inicio.
 *
 * - El botón de reproducir de la foto de la plaza y «Mira el video» abren el video
 *   de MercaMesa en YouTube, en una ventana (`HomeVideoModal`).
 * - «Así funciona» es una animación aparte, en la página. Con «reducir
 *   movimiento» no arranca sola: queda el póster.
 */
export function useHomeVideo() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [isOpen, setIsOpen] = useState(false);

  const scrollTo = useCallback(
    (anchor: string) => {
      document.getElementById(anchor)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    },
    [reducedMotion]
  );

  const play = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  return { videoRef, autoPlay: !reducedMotion, play, close, isOpen, scrollTo };
}
