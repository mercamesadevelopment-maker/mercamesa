'use client';

import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { usePaymentDetail } from '../../hooks/use-payment-detail';
import { ChargeBreakdown } from './charge-breakdown';
import { StoreMovements } from './store-movements';
import { MoneyFlow } from './money-flow';

/** El detalle de un pago: el cobro, cada comercio del pedido y a dónde fue la plata. */
export function PaymentDetailModal({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const { detail, loading, error } = usePaymentDetail(orderId);

  return (
    <Modal
      isOpen={!!orderId}
      onClose={onClose}
      title={detail?.order.code ? `Pedido ${detail.order.code}` : 'Detalle del pago'}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6 p-6">
        {loading && (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
          </div>
        )}
        {error && <div className="rounded-2xl bg-rl px-4 py-3 text-sm text-r">{error}</div>}
        {detail && (
          <>
            {detail.order.buyerName && (
              <p className="text-sm text-mm-txs">
                Comprador: <span className="font-bold text-mm-g">{detail.order.buyerName}</span>
                {detail.order.inStore && ' · venta de mostrador'}
              </p>
            )}
            <ChargeBreakdown detail={detail} />
            <StoreMovements detail={detail} />
            <MoneyFlow flow={detail.flow} />
          </>
        )}
      </div>
    </Modal>
  );
}
