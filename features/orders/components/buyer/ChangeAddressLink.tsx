'use client';

import { useEffect, useState } from 'react';
import { tiempoRestanteLabel } from '@/lib/orders/address-change-rules';
import { ChangeAddressModal } from './ChangeAddressModal';

interface ChangeAddressLinkProps {
  orderId: string | null | undefined;
  /** Hasta cuándo se puede cambiar (`address_change_until` de «Mis órdenes»). */
  until: string | null | undefined;
  onChanged: (mensaje: string) => void;
}

function segundosHasta(until: string | null | undefined): number {
  if (!until) return 0;
  return Math.max(0, Math.floor((new Date(until).getTime() - Date.now()) / 1000));
}

/**
 * «Cambiar · quedan N min» junto a «Entrega en». Se esconde solo cuando se
 * acaba el tiempo; si ya hay un domiciliario asignado lo dice el modal.
 */
export function ChangeAddressLink({ orderId, until, onChanged }: ChangeAddressLinkProps) {
  const [segundos, setSegundos] = useState(() => segundosHasta(until));
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    setSegundos(segundosHasta(until));
    if (!until) return;
    const t = setInterval(() => setSegundos(segundosHasta(until)), 1000);
    return () => clearInterval(t);
  }, [until]);

  if (!orderId || (segundos <= 0 && !abierto)) return null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setAbierto(true);
        }}
        className="mt-1 text-xs font-bold text-arcilla-oscura underline underline-offset-2 hover:text-tinta"
      >
        Cambiar <span className="font-mono font-normal">· {tiempoRestanteLabel(segundos)}</span>
      </button>
      <ChangeAddressModal
        isOpen={abierto}
        onClose={() => setAbierto(false)}
        orderId={orderId}
        onChanged={onChanged}
      />
    </>
  );
}
