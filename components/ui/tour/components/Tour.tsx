'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useTourTarget } from '../hooks/useTourTarget';
import type { TourRect, TourStep } from '../types';

interface TourProps {
  /** Los pasos; `null` o vacío es «sin recorrido». */
  pasos: TourStep[] | null;
  /** Al terminar, sea con «Listo» o con «Saltar» / Escape. */
  onTerminar: () => void;
}

const ANCHO_BURBUJA = 360;
const ALTO_ESTIMADO = 220;
const SEPARACION = 12;
const BORDE = 16;

/** Dónde va la burbuja: debajo del objetivo si cabe, si no encima; centrada si no hay objetivo. */
function posicionBurbuja(rect: TourRect | null): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const ancho = Math.min(ANCHO_BURBUJA, vw - BORDE * 2);
  if (!rect) {
    return { width: ancho, left: (vw - ancho) / 2, top: Math.max(BORDE, vh / 2 - ALTO_ESTIMADO / 2) };
  }
  const centro = rect.left + rect.width / 2;
  const left = Math.min(Math.max(centro - ancho / 2, BORDE), vw - ancho - BORDE);
  const abajo = rect.top + rect.height + SEPARACION;
  if (abajo + ALTO_ESTIMADO <= vh) return { width: ancho, left, top: abajo };
  const arriba = vh - rect.top + SEPARACION;
  if (rect.top - SEPARACION - ALTO_ESTIMADO >= 0) return { width: ancho, left, bottom: arriba };
  // Un objetivo casi tan alto como la pantalla (el menú): al lado, o encima de él abajo.
  if (rect.left + rect.width + SEPARACION + ancho <= vw - BORDE) {
    return { width: ancho, left: rect.left + rect.width + SEPARACION, top: Math.max(BORDE, vh / 2 - ALTO_ESTIMADO / 2) };
  }
  return { width: ancho, left, bottom: BORDE };
}

/**
 * Recorrido guiado: oscurece la pantalla, deja a la vista el elemento de cada
 * paso y explica qué es. No sabe de roles ni de rutas; recibe los pasos.
 * Escape salta; las flechas avanzan y regresan. Por encima de los paneles y
 * modales (z-[260]) y por debajo de `LegalGate` (z-[300]).
 */
export function Tour({ pasos, onTerminar }: TourProps) {
  const [indice, setIndice] = useState(0);
  const abierto = Boolean(pasos && pasos.length > 0);
  const paso = abierto ? pasos![Math.min(indice, pasos!.length - 1)] : null;
  const rect = useTourTarget(paso?.objetivo, abierto);
  const burbuja = useRef<HTMLDivElement>(null);
  const siguienteRef = useRef<HTMLButtonElement>(null);
  const [, forzar] = useState(0);

  // Un recorrido nuevo empieza en el primer paso.
  useEffect(() => setIndice(0), [pasos]);

  const total = pasos?.length ?? 0;
  const ultimo = indice >= total - 1;
  const siguiente = () => (ultimo ? onTerminar() : setIndice((i) => i + 1));
  const anterior = () => setIndice((i) => Math.max(0, i - 1));

  useEffect(() => {
    if (!abierto) return;
    siguienteRef.current?.focus({ preventScroll: true });
  }, [abierto, indice]);

  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onTerminar();
      } else if (e.key === 'ArrowRight') {
        siguiente();
      } else if (e.key === 'ArrowLeft') {
        anterior();
      } else if (e.key === 'Tab' && burbuja.current) {
        // El foco no sale de la burbuja.
        const focos = burbuja.current.querySelectorAll<HTMLElement>('button');
        if (focos.length === 0) return;
        const primero = focos[0];
        const fin = focos[focos.length - 1];
        if (e.shiftKey && document.activeElement === primero) {
          e.preventDefault();
          fin.focus();
        } else if (!e.shiftKey && document.activeElement === fin) {
          e.preventDefault();
          primero.focus();
        }
      }
    };
    const onResize = () => forzar((n) => n + 1);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, indice, total, onTerminar]);

  if (!abierto || !paso || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[260]" aria-live="polite">
      {/* Atrapa los clics: durante el recorrido no se usa la página de atrás. */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 rounded-2xl ring-2 ring-lima transition-transform duration-300 motion-reduce:transition-none"
          style={{
            width: rect.width,
            height: rect.height,
            transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
            boxShadow: '0 0 0 9999px rgb(14 59 47 / 0.6)',
          }}
        />
      ) : (
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-tinta/60" />
      )}

      <div
        ref={burbuja}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-titulo"
        aria-describedby="tour-texto"
        key={indice}
        className="fixed rounded-3xl bg-white p-5 shadow-2xl animate-fade-up motion-reduce:animate-none"
        style={posicionBurbuja(rect)}
      >
        <div className="mb-2 flex items-start justify-between gap-3">
          <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-tinta-suave">
            Paso {indice + 1} de {total}
          </p>
          <button
            type="button"
            onClick={onTerminar}
            aria-label="Saltar la guía"
            className="-m-1 rounded-full p-1 text-tinta-suave hover:bg-hueso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 id="tour-titulo" className="font-display text-lg font-extrabold leading-tight text-tinta">
          {paso.titulo}
        </h2>
        <p id="tour-texto" className="mt-1.5 text-sm leading-relaxed text-tinta-texto">
          {paso.texto}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex gap-1" aria-hidden>
            {pasos!.map((_, i) => (
              <span
                key={i}
                className={cn('h-1.5 rounded-full transition-all', i === indice ? 'w-5 bg-tinta' : 'w-1.5 bg-tinta/20')}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {indice > 0 ? (
              <button
                type="button"
                onClick={anterior}
                className="rounded-full px-3 py-2 text-sm font-bold text-tinta hover:bg-hueso"
              >
                Anterior
              </button>
            ) : (
              <button
                type="button"
                onClick={onTerminar}
                className="rounded-full px-3 py-2 text-sm font-bold text-tinta-suave hover:bg-hueso"
              >
                Saltar
              </button>
            )}
            <button
              ref={siguienteRef}
              type="button"
              onClick={siguiente}
              className="rounded-full bg-tinta px-5 py-2 text-sm font-extrabold text-lima hover:bg-tinta-media"
            >
              {ultimo ? 'Listo' : 'Siguiente'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
