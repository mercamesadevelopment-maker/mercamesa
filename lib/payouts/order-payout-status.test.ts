import { describe, expect, it } from 'vitest';
import { toOrderPayoutStatus } from './order-payout-status';

describe('el pago al comercio de una parte de pedido', () => {
  it('pagada, con la fecha y la dispersión', () => {
    expect(
      toOrderPayoutStatus([{ paid_at: '2026-12-12T15:00:00Z', payouts: { consecutive: 14, status: 'approved' } }])
    ).toEqual({ state: 'paid', consecutive: 14, paidAt: '2026-12-12T15:00:00Z' });
  });

  it('en una dispersión aprobada sin marcar: pendiente', () => {
    expect(toOrderPayoutStatus([{ paid_at: null, payouts: { consecutive: 14, status: 'approved' } }])?.state).toBe('pending');
  });

  it('un borrador o una cancelada no se muestran', () => {
    expect(toOrderPayoutStatus([{ paid_at: null, payouts: { consecutive: 15, status: 'draft' } }])).toBeNull();
    expect(toOrderPayoutStatus([{ paid_at: null, payouts: { consecutive: 13, status: 'cancelled' } }])).toBeNull();
    expect(toOrderPayoutStatus([])).toBeNull();
  });
});
