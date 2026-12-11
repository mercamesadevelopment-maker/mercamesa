import { useEffect, useState } from 'react';
import type { OrderPayoutStatus } from '@/lib/payouts/order-payout-status';
import { fetchOrderPayoutStatusService } from '../services/payout-status.service';

/** El pago al comercio de la parte, solo mientras el detalle está abierto. */
export function useOrderPayoutStatus(storeOrderId: string | null, enabled: boolean) {
  const [status, setStatus] = useState<OrderPayoutStatus | null>(null);

  useEffect(() => {
    if (!enabled || !storeOrderId) return;
    let vigente = true;
    setStatus(null);
    fetchOrderPayoutStatusService(storeOrderId)
      .then((data) => vigente && setStatus(data))
      .catch(() => {
        // Es un dato de más en el detalle: si falla, el resto sigue.
      });
    return () => {
      vigente = false;
    };
  }, [storeOrderId, enabled]);

  return status;
}
