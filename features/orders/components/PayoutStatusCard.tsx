import React from 'react';
import { Landmark } from 'lucide-react';
import { fechaCorta } from '@/lib/dates/relative-time';
import type { OrderPayoutStatus } from '@/lib/payouts/order-payout-status';

/** Si a la tienda ya se le pagó esta parte. Solo la ven la tienda y el admin. */
export function PayoutStatusCard({ status }: { status: OrderPayoutStatus | null }) {
  if (!status) return null;
  const dispersion = status.consecutive != null ? ` (dispersión #${status.consecutive})` : '';

  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-mm-crd bg-mm-gbg/30 p-4">
      <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-mm-g" />
      <p className="text-sm text-mm-txs">
        {status.state === 'paid' ? (
          <>
            <span className="font-bold text-ok">Pagada al comercio</span>
            {status.paidAt && ` el ${fechaCorta(status.paidAt)}`}
            {dispersion}
          </>
        ) : (
          <>
            <span className="font-bold text-mm-g">En proceso de pago al comercio</span>
            {dispersion}
          </>
        )}
      </p>
    </div>
  );
}
