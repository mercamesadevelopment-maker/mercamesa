import type { OrderPayoutState } from './payment-detail-rules';
/** Lo que devuelven los listados de Contabilidad. Los comparten el servidor y la pantalla. */

import type { OrderInvoiceLink } from '@/lib/siigo/invoice-link';

export interface Page<T, Totals> {
  rows: T[];
  totals: Totals;
  total: number;
  page: number;
  pageSize: number;
}

export interface PaymentRow {
  id: string;
  createdAt: string;
  orderId: string;
  orderCode: string | null;
  buyerName: string | null;
  storeNames: string[];
  marketplaceNames: string[];
  provider: string;
  method: string | null;
  status: string;
  amount: number;
  /** Cómo va el pago a los comercios del pedido (`orderPayoutState`). */
  payoutState: OrderPayoutState;
}

export interface PaymentTotals {
  approved: number;
  approvedCount: number;
  notApproved: number;
  notApprovedCount: number;
}

export interface CreditNoteRow {
  id: string;
  createdAt: string;
  /** El enlace de la nota en Siigo, si ya existe. Se arma igual que el de la factura. */
  document: OrderInvoiceLink | null;
  status: string;
  lastError: string | null;
  orderCode: string | null;
  pqrsCode: string | null;
  buyerName: string | null;
  storeName: string | null;
  marketplaceName: string | null;
  amount: number;
  liable: string;
}

export interface CreditNoteTotals {
  amount: number;
  sent: number;
  pending: number;
  failed: number;
}

export interface RefundRow {
  id: string;
  createdAt: string;
  orderCode: string | null;
  pqrsCode: string | null;
  buyerName: string | null;
  storeName: string | null;
  marketplaceName: string | null;
  amount: number;
  status: 'money_pending' | 'money_paid';
  reference: string | null;
  paidAt: string | null;
  paidByName: string | null;
}

export interface RefundTotals {
  pending: number;
  pendingCount: number;
  paid: number;
  paidCount: number;
}

export interface AccountingOptions {
  stores: { id: string; name: string; marketplaceId: string | null }[];
  marketplaces: { id: string; name: string }[];
}

/** El detalle de un pago en Contabilidad → Pagos (`lib/accounting/payment-detail.ts`). */
export interface PaymentDetail {
  order: {
    id: string;
    code: string | null;
    createdAt: string;
    status: string;
    paymentStatus: string;
    buyerName: string | null;
    inStore: boolean;
  };
  money: import('./payment-detail-rules').DetailMoney;
  charges: { label: string; amount: number }[];
  attempts: { createdAt: string; provider: string; status: string; amount: number; method: string | null }[];
  parts: {
    id: string;
    code: string | null;
    storeName: string;
    status: string;
    subtotal: number;
    entitlement: number;
    payoutState: import('./payment-detail-rules').PayoutState;
    payouts: import('./payment-detail-rules').PayoutLink[];
    dispatched: boolean;
    items: { name: string; quantity: number; unit: string; unitPrice: number; total: number }[];
    history: { status: string; at: string; reversal: boolean; notes: string | null }[];
  }[];
  refunds: (import('./payment-detail-rules').DetailRefund & {
    id: string;
    createdAt: string;
    storeName: string | null;
    scope: string;
    status: string;
    origin: string | null;
  })[];
  credit: { createdAt: string; kind: string; amount: number; orderCode: string | null }[];
  flow: import('./payment-detail-rules').MoneyFlow;
}
