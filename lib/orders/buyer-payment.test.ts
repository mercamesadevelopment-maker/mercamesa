import { describe, expect, it } from 'vitest';
import { refundReason } from './buyer-payment';

describe('por qué se devolvió (estado_pago)', () => {
  it('distingue la cancelación del comercio de la del comprador', () => {
    expect(refundReason('store_cancel')).toBe('cancelacion');
    expect(refundReason('buyer_cancel')).toBe('cancelado_por_comprador');
  });

  // Un producto que el comercio no tenía salía como «caso», sin caso.
  it('un producto cancelado por el comercio es una cancelación, no un caso', () => {
    expect(refundReason('item_cancel')).toBe('cancelacion');
  });

  it('lo demás, como antes', () => {
    expect(refundReason('address_change')).toBe('cambio_direccion');
    expect(refundReason('pqrs')).toBe('caso');
  });
});
