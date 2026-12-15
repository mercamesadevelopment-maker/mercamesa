'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Table } from '@/components/ui/table/components/Table';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { fechaCompleta, fechaCorta } from '@/lib/dates/relative-time';
import type { PaymentRow } from '@/lib/accounting/types';
import {
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABEL,
  paymentProviderLabel,
  paymentStatusLabel,
} from '@/lib/accounting/payment-labels';
import { ORDER_PAYOUT_LABEL, ORDER_PAYOUT_STATES, type OrderPayoutState } from '@/lib/accounting/payment-detail-rules';
import { useAccountingList } from '../hooks/use-accounting-list';
import { exportPayments, fetchPayments } from '../services/accounting.service';
import { TotalsCards } from './totals-cards';
import { ListState } from './list-state';
import { totalPages, type AccountingTabProps } from '../types/tab-props';
import { PaymentDetailModal } from './payments/payment-detail-modal';

const ESTADO_CLASE: Record<string, string> = {
  approved: 'bg-okl text-ok',
  pending: 'bg-warnl text-warn',
  processing: 'bg-bluel text-blue',
  rejected: 'bg-rl text-r',
  refunded: 'bg-mm-gbg text-mm-txw',
  disputed: 'bg-rl text-r',
};

const DISPERSION_CLASE: Record<OrderPayoutState, string> = {
  pagado: 'bg-okl text-ok',
  parcial: 'bg-bluel text-blue',
  en_proceso: 'bg-bluel text-blue',
  pendiente: 'bg-warnl text-warn',
  no_aplica: '',
};

const selectClass =
  'w-48 rounded-2xl border border-mm-crd bg-white px-4 py-2.5 text-sm font-medium text-mm-g focus:outline-none focus:ring-2 focus:ring-mm-g/20';

interface PaymentsTabProps extends AccountingTabProps {
  statusFilters: { paymentStatus: string; payoutState: string };
  onStatusFiltersChange: (changes: { paymentStatus?: string; payoutState?: string }) => void;
}

/**
 * Los pagos de los compradores: cada intento contra la pasarela y los pagos con
 * saldo a favor. Un clic en la fila abre el detalle del pedido: el cobro, cada
 * comercio y a dónde fue la plata.
 */
export function PaymentsTab({
  query,
  filterQuery = '',
  pagination,
  statusFilters,
  onStatusFiltersChange,
}: PaymentsTabProps) {
  const { data, loading, error } = useAccountingList(fetchPayments, query);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const exportar = async () => {
    setExportando(true);
    setExportError(null);
    try {
      await exportPayments(filterQuery);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'No se pudo generar el Excel.');
    } finally {
      setExportando(false);
    }
  };

  const columns = [
    {
      key: 'createdAt',
      label: 'Fecha',
      render: (p: PaymentRow) => (
        <span className="whitespace-nowrap text-xs text-mm-txs" title={fechaCompleta(p.createdAt)}>{fechaCorta(p.createdAt)}</span>
      ),
    },
    {
      key: 'order',
      label: 'Pedido',
      render: (p: PaymentRow) => (
        <div>
          <p className="whitespace-nowrap font-mono text-xs font-bold text-mm-g">{p.orderCode ?? '—'}</p>
          <p className="text-xs text-mm-txw">{p.buyerName ?? 'Cliente'}</p>
        </div>
      ),
    },
    {
      key: 'stores',
      label: 'Comercio y plaza',
      render: (p: PaymentRow) => (
        <div className="text-xs">
          <p className="text-mm-txs">{p.storeNames.join(', ') || '—'}</p>
          <p className="text-mm-txw">{p.marketplaceNames.join(', ')}</p>
        </div>
      ),
    },
    {
      key: 'method',
      label: 'Medio',
      render: (p: PaymentRow) => (
        <div className="text-xs">
          <p className="text-mm-txs">{p.method ?? '—'}</p>
          <p className="text-mm-txw">{paymentProviderLabel(p.provider)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (p: PaymentRow) => (
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', ESTADO_CLASE[p.status] ?? 'bg-mm-gbg text-mm-txw')}>
          {paymentStatusLabel(p.status)}
        </span>
      ),
    },
    {
      key: 'payoutState',
      label: 'Dispersión',
      render: (p: PaymentRow) =>
        p.payoutState === 'no_aplica' ? (
          <span className="text-xs text-mm-txw">—</span>
        ) : (
          <span
            className={cn(
              'whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold',
              DISPERSION_CLASE[p.payoutState]
            )}
          >
            {ORDER_PAYOUT_LABEL[p.payoutState]}
          </span>
        ),
    },
    {
      key: 'amount',
      label: 'Monto',
      render: (p: PaymentRow) => <span className="font-bold text-mm-g">{formatCOP(p.amount)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Estado del pago"
          value={statusFilters.paymentStatus}
          onChange={(e) => onStatusFiltersChange({ paymentStatus: e.target.value })}
          className={selectClass}
        >
          <option value="">Todos los estados</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>{PAYMENT_STATUS_LABEL[s]}</option>
          ))}
        </select>
        <select
          aria-label="Estado de la dispersión"
          value={statusFilters.payoutState}
          onChange={(e) => onStatusFiltersChange({ payoutState: e.target.value })}
          className={selectClass}
          title="Si a los comercios del pedido ya se les pagó"
        >
          <option value="">Toda dispersión</option>
          {ORDER_PAYOUT_STATES.map((s) => (
            <option key={s} value={s}>{ORDER_PAYOUT_LABEL[s]}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-3">
          {exportError && <span className="text-xs font-medium text-r">{exportError}</span>}
          <Button
            variant="outline"
            onClick={exportar}
            loading={exportando}
            disabled={!data || data.total === 0}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Exportar Excel
          </Button>
        </div>
      </div>
      {data && (
        <TotalsCards
          cards={[
            {
              label: 'Pagos aprobados',
              value: formatCOP(data.totals.approved),
              hint: `${data.totals.approvedCount} ${data.totals.approvedCount === 1 ? 'pago' : 'pagos'}`,
              tone: 'ok',
            },
            {
              label: 'Sin aprobar',
              value: formatCOP(data.totals.notApproved),
              hint: `${data.totals.notApprovedCount} intentos rechazados, pendientes o reembolsados`,
            },
          ]}
        />
      )}
      <ListState loading={loading && !data} error={error}>
        <div className="rounded-3xl border border-mm-crd bg-white">
          <Table<PaymentRow>
            data={data?.rows ?? []}
            columns={columns}
            getRowKey={(p) => p.id}
            onRowClick={(p) => setOrderId(p.orderId)}
            emptyMessage="Ningún pago cumple los filtros."
            {...pagination}
            totalPages={totalPages(data)}
          />
        </div>
      </ListState>
      <PaymentDetailModal orderId={orderId} onClose={() => setOrderId(null)} />
    </div>
  );
}
