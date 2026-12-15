import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { fechaCompleta, fechaCorta } from '@/lib/dates/relative-time';
import { STORE_STATUS_LABELS } from '@/lib/orders/status-labels';
import { CREDIT_MOVEMENT_LABEL, PAYOUT_STATE_LABEL } from '@/lib/accounting/payment-detail-rules';
import type { PaymentDetail } from '@/lib/accounting/types';

const estado = (s: string) => STORE_STATUS_LABELS[s as keyof typeof STORE_STATUS_LABELS] ?? s;

const DESTINO: Record<string, string> = { credit: 'al saldo a favor' };
const ASUME: Record<string, string> = {
  platform: 'la asume MercaMesa',
  store: 'la asume el comercio',
  logistics: 'la asume logística',
};

/** Cada comercio del pedido: su estado, su historial, sus devoluciones y si ya se le pagó. */
export function StoreMovements({ detail }: { detail: PaymentDetail }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-mm-g">Movimientos por comercio</h3>

      {detail.parts.map((p) => {
        const devoluciones = detail.refunds.filter((r) => r.storeOrderId === p.id);
        return (
          <div key={p.id} className="rounded-2xl border border-mm-crd p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold text-mm-g">{p.storeName}</p>
                <p className="font-mono text-xs text-mm-txw">{p.code}</p>
              </div>
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-bold',
                  p.status === 'cancelled' || p.status === 'returned' ? 'bg-rl text-r' : 'bg-mm-gbg text-mm-g'
                )}
              >
                {estado(p.status)}
              </span>
            </div>

            <div className="mt-3 space-y-0.5 text-xs text-mm-txs">
              {p.items.map((i, k) => (
                <div key={k} className="flex justify-between gap-3">
                  <span>
                    {i.quantity} {i.unit} · {i.name} a {formatCOP(i.unitPrice)}
                  </span>
                  <span className="font-mono">{formatCOP(i.total)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-mm-crd/60 pt-1 font-bold">
                <span>Productos de este comercio</span>
                <span className="font-mono">{formatCOP(p.subtotal)}</span>
              </div>
            </div>

            {p.history.length > 0 && (
              <div className="mt-3 text-xs text-mm-txw">
                <p className="mb-1 font-bold text-mm-txs">Historial</p>
                {p.history.map((h, k) => (
                  <p key={k} title={fechaCompleta(h.at)}>
                    {fechaCorta(h.at)} · {estado(h.status)}
                    {h.reversal && ' (corrección manual)'}
                    {h.notes && ` · ${h.notes}`}
                  </p>
                ))}
              </div>
            )}

            {devoluciones.map((r) => (
              <div key={r.id} className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">
                  Devolución de {formatCOP(r.total)} {DESTINO[r.method] ?? 'en dinero'}, {ASUME[r.liable] ?? r.liable} ·{' '}
                  {fechaCorta(r.createdAt)}
                </p>
                <p>
                  Productos {formatCOP(r.products)} · comisión de servicio {formatCOP(r.serviceCommission)} · comisión de
                  plataforma {formatCOP(r.platformCommission)}
                  {r.messages > 0 && ` · mensajes ${formatCOP(r.messages)}`}
                  {r.delivery > 0 && ` · domicilio ${formatCOP(r.delivery)}`}
                </p>
                {r.charge && (
                  <p>
                    Se le descuenta al comercio {formatCOP(r.charge.amount)}
                    {r.charge.voided ? ' (anulado)' : ''}.
                  </p>
                )}
              </div>
            ))}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-mm-crd pt-2 text-xs">
              <span className="text-mm-txs">
                Le toca al comercio: <span className="font-bold text-mm-g">{formatCOP(p.entitlement)}</span>
              </span>
              {p.entitlement > 0 && (
                <span className={cn('font-bold', p.payoutState === 'pagada' ? 'text-ok' : 'text-amber-700')}>
                  {PAYOUT_STATE_LABEL[p.payoutState]}
                  {p.payouts[0]?.consecutive != null && ` (dispersión #${p.payouts[0].consecutive})`}
                </span>
              )}
            </div>
          </div>
        );
      })}

      {/* Una devolución del pedido completo no es de una parte. */}
      {detail.refunds
        .filter((r) => !r.storeOrderId)
        .map((r) => (
          <div key={r.id} className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Devolución del pedido completo de {formatCOP(r.total)} {DESTINO[r.method] ?? 'en dinero'} ·{' '}
            {fechaCorta(r.createdAt)}
          </div>
        ))}

      {detail.credit.length > 0 && (
        <div className="text-xs text-mm-txw">
          <p className="mb-1 font-bold text-mm-txs">Saldo a favor del comprador</p>
          {detail.credit.map((c, k) => (
            <p key={k}>
              {fechaCorta(c.createdAt)} · {CREDIT_MOVEMENT_LABEL[c.kind] ?? c.kind} ·{' '}
              <span className={cn('font-mono', c.amount < 0 ? 'text-r' : 'text-ok')}>
                {c.amount > 0 ? '+' : ''}
                {formatCOP(c.amount)}
              </span>
              {c.orderCode && c.orderCode !== detail.order.code && ` · en ${c.orderCode}`}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
