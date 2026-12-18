'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from '@/features/auth/session-context';
import { Tour } from '@/components/ui/tour/components/Tour';
import {
  bienvenidaDe,
  marcarVisto,
  recorridoParaRepetir,
  recorridoPendiente,
  rolDeRecorrido,
  type Recorrido,
} from '@/lib/onboarding/tours';
import { marcarRecorridoVisto } from './services/onboarding.service';

/** Lo que tarda en salir un recorrido después de entrar a la pantalla: que ya estén pintados sus objetivos. */
const ESPERA_MS = 600;

interface OnboardingValue {
  /** Esta persona tiene recorridos (comprador o comercio). */
  disponible: boolean;
  /** Hay un recorrido esperando o en pantalla (o todavía no se sabe): el chat de Carolina no se abre solo. */
  pendiente: boolean;
  /** Repite el recorrido de esta pantalla, o la bienvenida si no tiene. */
  repetir: () => void;
  verBienvenida: () => void;
}

const OnboardingContext = createContext<OnboardingValue>({
  disponible: false,
  pendiente: false,
  repetir: () => {},
  verBienvenida: () => {},
});

/**
 * Los recorridos guiados del comprador y del comercio: la bienvenida la primera
 * vez y el de cada módulo la primera vez que entra a él (`lib/onboarding/tours.ts`).
 * Lo visto se guarda en la cuenta. Espera a que no haya nada encima (`bloqueado`:
 * los documentos legales por aceptar).
 */
export function OnboardingProvider({ bloqueado, children }: { bloqueado: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const { hydrated, isLoggedIn, role, profile, updateProfile } = useSession();
  const rol = hydrated && isLoggedIn ? rolDeRecorrido(role) : null;
  const vistos = profile.onboardingSeen;
  const [actual, setActual] = useState<Recorrido | null>(null);

  const siguiente = rol && vistos ? recorridoPendiente(pathname, rol, vistos) : null;

  // Otra pantalla: el recorrido abierto era de la anterior.
  useEffect(() => setActual(null), [pathname]);

  useEffect(() => {
    if (!siguiente || actual || bloqueado) return;
    const t = window.setTimeout(() => setActual(siguiente), ESPERA_MS);
    return () => window.clearTimeout(t);
  }, [siguiente, actual, bloqueado]);

  const terminar = useCallback(() => {
    if (!actual) return;
    const clave = actual.clave;
    setActual(null);
    if (!vistos?.includes(clave)) {
      updateProfile({ onboardingSeen: marcarVisto(vistos ?? [], clave) });
      marcarRecorridoVisto(clave);
    }
  }, [actual, vistos, updateProfile]);

  const repetir = useCallback(() => {
    if (rol) setActual(recorridoParaRepetir(pathname, rol));
  }, [rol, pathname]);

  const verBienvenida = useCallback(() => {
    if (rol) setActual(bienvenidaDe(rol));
  }, [rol]);

  const value = useMemo<OnboardingValue>(
    () => ({
      disponible: Boolean(rol),
      pendiente: Boolean(rol) && (!vistos || Boolean(siguiente) || Boolean(actual)),
      repetir,
      verBienvenida,
    }),
    [rol, vistos, siguiente, actual, repetir, verBienvenida],
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
      <Tour pasos={actual && !bloqueado ? actual.pasos : null} onTerminar={terminar} />
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingValue {
  return useContext(OnboardingContext);
}
