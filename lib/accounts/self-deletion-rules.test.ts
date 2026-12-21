import { describe, expect, it } from 'vitest';
import { canSelfDelete, creditBlock, pendingOrderCount, selfDeletionBlock } from './self-deletion-rules';

describe('eliminar la cuenta: quién puede', () => {
  it('solo el comprador, minorista o mayorista', () => {
    expect(canSelfDelete('retail')).toBe(true);
    expect(canSelfDelete('wholesale')).toBe(true);
    for (const rol of ['provider', 'runner', 'logistics', 'accountant', 'admin'] as const) {
      expect(canSelfDelete(rol)).toBe(false);
    }
  });
});

describe('eliminar la cuenta: qué lo impide', () => {
  const libre = { role: 'retail' as const, pendingOrders: 0, hasOpenRequest: false };

  it('sin pedidos ni solicitud abierta, puede', () => {
    expect(selfDeletionBlock(libre)).toBeNull();
  });

  it('un comerciante va por PQRS', () => {
    expect(selfDeletionBlock({ ...libre, role: 'provider' })?.code).toBe('no_es_comprador');
  });

  it('con pedidos sin terminar, no', () => {
    const bloqueo = selfDeletionBlock({ ...libre, pendingOrders: 2 });
    expect(bloqueo?.code).toBe('pedidos_en_curso');
    expect(bloqueo?.message).toContain('2 pedidos');
  });

  it('con una solicitud abierta, no la repite', () => {
    expect(selfDeletionBlock({ ...libre, hasOpenRequest: true })?.code).toBe('solicitud_abierta');
  });

  it('el mensaje no dice «tienda»', () => {
    expect(selfDeletionBlock({ ...libre, role: 'provider' })?.message).not.toMatch(/tienda/i);
  });
});

describe('pedidos sin terminar', () => {
  it('cuenta lo que no está entregado, cancelado o devuelto, y lo que tiene un pago en proceso', () => {
    expect(
      pendingOrderCount([
        { status: 'delivered', payment_status: 'approved' },
        { status: 'cancelled', payment_status: 'processing' },
        { status: 'packing', payment_status: 'approved' },
        { status: 'returned', payment_status: 'approved' },
      ])
    ).toBe(2);
  });
});

describe('saldo a favor antes de suprimir', () => {
  // Antes el superadmin y el cierre por inactividad suprimían una cuenta con saldo y el dinero se perdía.
  it('con saldo, no se suprime hasta registrar la devolución', () => {
    expect(creditBlock(30000)?.message).toContain('30.000');
  });

  it('sin saldo, o en cero, sí', () => {
    expect(creditBlock(0)).toBeNull();
    expect(creditBlock(-1)).toBeNull();
  });
});
