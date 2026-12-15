/**
 * Cómo se dicen en pantalla y en el Excel los estados y proveedores de un pago
 * (`payments`). Lo comparten la pestaña Pagos y su exportación.
 */

export const PAYMENT_STATUSES = ['approved', 'pending', 'processing', 'rejected', 'refunded', 'disputed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  approved: 'Aprobado',
  pending: 'Pendiente',
  processing: 'En proceso',
  rejected: 'Rechazado',
  refunded: 'Reembolsado',
  disputed: 'En disputa',
};

export const PAYMENT_PROVIDER_LABEL: Record<string, string> = { zonapagos: 'ZonaPagos', saldo: 'Saldo a favor' };

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABEL[status as PaymentStatus] ?? status;
}

export function paymentProviderLabel(provider: string): string {
  return PAYMENT_PROVIDER_LABEL[provider] ?? provider;
}
