'use client';

import { useEffect, useState } from 'react';
import type { StoreMinimum } from '@/lib/orders/minimum-order';
import { fetchOrderMinimums } from '@/features/orders/services/order-minimums.service';

/**
 * El pedido mínimo de MercaMesa, para decirle al admin o al comerciante qué se
 * usa si deja vacío el del comercio. `null` mientras carga o si no se pudo leer.
 */
export function useMercaMesaMinimum(): StoreMinimum | null {
  const [global, setGlobal] = useState<StoreMinimum | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchOrderMinimums()
      .then((r) => {
        if (!cancelled) setGlobal(r.global);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return global;
}
