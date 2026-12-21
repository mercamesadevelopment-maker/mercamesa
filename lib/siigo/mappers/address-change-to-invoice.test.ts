import { describe, expect, it } from 'vitest';
import {
  addressChangeIdempotencyKey,
  buildAddressChangeInvoicePayload,
  type AddressChangeInvoiceContext,
} from './address-change-to-invoice';

const ctx = (over: Partial<AddressChangeInvoiceContext> = {}): AddressChangeInvoiceContext => ({
  changeId: '7b0e7c1a-1111-4222-8333-944455556666',
  orderCode: 'MM-2026-001017',
  amount: 4500,
  paymentMethod: 'credit_card',
  costCenterId: 7,
  deliveryProductCode: 'Domicilios',
  buyer: {
    identification: '123',
    fullName: 'Comprador',
    businessName: null,
    contactName: null,
    email: null,
    phone: null,
    siigoIdType: '13',
    requiresBusinessName: false,
    addressLine: null,
  },
  ...over,
});

describe('factura de la diferencia de un cambio de dirección', () => {
  it('una sola línea «Domicilio» por la diferencia, pagada completa', () => {
    const p = buildAddressChangeInvoicePayload(ctx());
    expect(p.items).toEqual([{ code: 'Domicilios', description: 'Domicilio', quantity: 1, taxed_price: 4500 }]);
    expect(p.payments).toHaveLength(1);
    expect(p.payments[0].value).toBe(4500);
    expect(p.cost_center).toBe(7);
  });

  it('sin diferencia o sin código de Domicilio no se factura', () => {
    expect(() => buildAddressChangeInvoicePayload(ctx({ amount: 0 }))).toThrow();
    expect(() => buildAddressChangeInvoicePayload(ctx({ deliveryProductCode: '' }))).toThrow();
  });

  it('la clave de idempotencia no choca con la del pedido y cabe en 30 caracteres', () => {
    const clave = addressChangeIdempotencyKey('MM-2026-001017', ctx().changeId);
    expect(clave).toMatch(/^[A-Za-z0-9]+$/);
    expect(clave.length).toBeLessThanOrEqual(30);
    expect(clave.startsWith('MM2026001017CD')).toBe(true);
    expect(clave).not.toBe('MM2026001017');
  });
});
