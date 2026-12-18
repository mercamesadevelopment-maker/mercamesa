'use client';

import { HelpCircle } from 'lucide-react';
import { useOnboarding } from '../onboarding-context';

/** El «?» de la barra de arriba: repite la guía de la pantalla. Solo comprador y comercio. */
export function HelpTourButton() {
  const { disponible, repetir } = useOnboarding();
  if (!disponible) return null;

  return (
    <button
      type="button"
      data-tour="ayuda"
      onClick={repetir}
      aria-label="Ver la guía de esta pantalla"
      title="Ver la guía de esta pantalla"
      className="p-2 hover:bg-white/10 rounded-full transition-colors"
    >
      <HelpCircle className="w-6 h-6" />
    </button>
  );
}
