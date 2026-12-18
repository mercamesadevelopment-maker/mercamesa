'use client';

import { useEffect } from 'react';
import { useSession } from '@/features/auth/session-context';
import { useOnboarding } from '@/features/onboarding/onboarding-context';
import { bogotaToday } from '@/lib/accounting/logistics-report';
import { autoOpenKey, debeAbrirCarolina } from '@/lib/meteor-chat/auto-open';
import { useCarolinaChat } from '../hooks/useCarolinaChat';
import { CarolinaCard } from './CarolinaCard';

/**
 * La tarjeta de Carolina en Plazas y en el tablero del comercio. Solo aparece si
 * el chat cargó para esta persona, y la primera vez del día lo abre solo, si no
 * hay un recorrido guiado esperando.
 */
export function CarolinaCallout({
  variante,
  contenedor,
}: {
  variante: 'comprador' | 'comercio';
  /** Clases del contenedor (márgenes de la página): sin tarjeta no queda un hueco. */
  contenedor?: string;
}) {
  const { profile } = useSession();
  const { widget, disponible, abrir } = useCarolinaChat();
  const { pendiente } = useOnboarding();
  // El widget del rol tiene que ser el de la tarjeta: un comercio no ve la de compradores.
  const propia = disponible && widget === (variante === 'comprador' ? 'compradores' : 'comercios');

  useEffect(() => {
    if (!propia || !profile.id) return;
    const clave = autoOpenKey(profile.id);
    const hoy = bogotaToday();
    if (!debeAbrirCarolina(localStorage.getItem(clave), hoy, pendiente)) return;
    localStorage.setItem(clave, hoy);
    abrir();
  }, [propia, profile.id, pendiente, abrir]);

  if (!propia) return null;
  return (
    <div className={contenedor}>
      <CarolinaCard variante={variante} onAbrir={abrir} />
    </div>
  );
}
