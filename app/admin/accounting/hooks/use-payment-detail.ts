'use client';

import { useEffect, useState } from 'react';
import type { PaymentDetail } from '@/lib/accounting/types';
import { fetchPaymentDetail } from '../services/accounting.service';

/** El detalle del pedido elegido en Pagos; `null` mientras no hay ninguno. */
export function usePaymentDetail(orderId: string | null) {
  const [detail, setDetail] = useState<PaymentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    if (!orderId) return;
    let vigente = true;
    setLoading(true);
    fetchPaymentDetail(orderId)
      .then((d) => vigente && setDetail(d))
      .catch((e) => vigente && setError(e instanceof Error ? e.message : 'No se pudo cargar el detalle.'))
      .finally(() => vigente && setLoading(false));
    return () => {
      vigente = false;
    };
  }, [orderId]);

  return { detail, loading, error };
}
