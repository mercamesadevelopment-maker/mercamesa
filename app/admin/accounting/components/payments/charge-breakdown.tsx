import { formatCOP } from '@/lib/utils/format';
import { fechaCorta } from '@/lib/dates/relative-time';
import { PAYMENT_STATUS_LABELS } from '@/lib/orders/status-labels';
import type { PaymentDetail } from '@/lib/accounting/types';

const PROVEEDOR: Record<string, string> = { zonapagos: 'ZonaPagos', saldo: 'Saldo a favor' };

/** Lo que se le cobró al comprador, como en su factura, y cómo lo pagó. */
export function ChargeBreakdown({ detail }: { detail: PaymentDetail }) {
  const { money, charges, attempts } = detail;
  const suma = charges.reduce((s, l) => s + l.amount, 0);

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-mm-g">Desglose del cobro</h3>
      <div className="rounded-2xl border border-mm-crd p-4 text-sm">
        {charges.map((l) => (
          <div key={l.label} className="flex justify-between py-1 text-mm-txs">
            <span>{l.label}</span>
            <span className="font-mono">{formatCOP(l.amount)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between border-t border-mm-crd pt-2 font-bold text-mm-g">
          <span>{detail.order.paymentStatus === 'approved' ? 'Total cobrado' : 'Total del pedido (no se pagó)'}</span>
          <span className="font-mono">{formatCOP(money.total)}</span>
        </div>
        {suma !== money.total && (
          <p className="mt-2 text-xs text-r">Las líneas suman {formatCOP(suma)}: no cuadran con el total del pedido.</p>
        )}
        <p className="mt-2 text-xs text-mm-txw">
          Pagado con saldo a favor {formatCOP(money.creditApplied)} · ZonaPagos {formatCOP(money.total - money.creditApplied)}
          {money.discount > 0 && ` · ahorro por ofertas ${formatCOP(money.discount)}`}
          {money.storeDeliveryOutside > 0 &&
            ` · domicilio del comercio pagado al recibir ${formatCOP(money.storeDeliveryOutside)} (no entra al total)`}
        </p>
      </div>

      {attempts.length > 0 && (
        <div className="text-xs text-mm-txw">
          <p className="mb-1 font-bold text-mm-txs">Intentos de pago</p>
          {attempts.map((a, i) => (
            <p key={i}>
              {fechaCorta(a.createdAt)} · {PROVEEDOR[a.provider] ?? a.provider}
              {a.method && ` · ${a.method}`} · {PAYMENT_STATUS_LABELS[a.status as keyof typeof PAYMENT_STATUS_LABELS] ?? a.status} ·{' '}
              {formatCOP(a.amount)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
