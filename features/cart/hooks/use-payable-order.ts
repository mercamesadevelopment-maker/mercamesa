'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@/features/auth/session-context';
import { hasPayableOrder } from '../services/cart.service';

/**
 * Si el comprador tiene un pedido pendiente de pago. Se consulta solo cuando
 * `enabled` —la canasta abierta—: vacía, explica a dónde se fue lo de un pedido
 * de antes; llena, avisa que no pague dos veces si ya pagó en la pasarela.
 */
export function usePayableOrder(enabled: boolean): boolean {
  const session = useSession();
  const buyerId = session.profile?.id;
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!enabled || !buyerId) {
      setPending(false);
      return;
    }

    let cancelled = false;
    hasPayableOrder(buyerId)
      .then((value) => {
        if (!cancelled) setPending(value);
      })
      .catch(() => {
        if (!cancelled) setPending(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, buyerId]);

  return pending;
}
