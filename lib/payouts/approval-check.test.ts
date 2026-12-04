import { describe, expect, it } from 'vitest';
import { storesWithUnverifiedAccount, unverifiedAccountsMessage } from './approval-check';

describe('storesWithUnverifiedAccount', () => {
  it('solo las vigentes y verificadas pasan', () => {
    expect(
      storesWithUnverifiedAccount([
        { storeName: 'Doña Rosa', account: { status: 'verified', is_current: true } },
        { storeName: 'Tolú', account: { status: 'rejected', is_current: true } },
        { storeName: 'Tolú', account: { status: 'rejected', is_current: true } },
        { storeName: 'Arepas', account: { status: 'verified', is_current: false } },
      ])
    ).toEqual(['Arepas', 'Tolú']);
  });

  it('el mensaje nombra el comercio y dice qué hacer', () => {
    expect(unverifiedAccountsMessage(['Tolú'])).toMatch(/Tolú.*Anula este borrador/);
  });
});
