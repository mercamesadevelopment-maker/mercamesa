import { describe, expect, it } from 'vitest';
import { blocksRegeneration, paidNotificationMessage, parseMarkPaidInput, testPaidNotificationMessage } from './mark-paid-rules';

const id = '00000000-0000-4000-8000-000000000001';

describe('marcar órdenes de una dispersión como pagadas', () => {
  it('acepta «todas» o una lista de ids, sin repetidos', () => {
    expect(parseMarkPaidInput({ all: true })).toEqual({ all: true });
    expect(parseMarkPaidInput({ itemIds: [id, id] })).toEqual({ itemIds: [id] });
  });

  it('rechaza una lista vacía o con algo que no es un id', () => {
    expect(parseMarkPaidInput({})).toHaveProperty('error');
    expect(parseMarkPaidInput({ itemIds: [] })).toHaveProperty('error');
    expect(parseMarkPaidInput({ itemIds: ['1; drop table'] })).toHaveProperty('error');
    expect(parseMarkPaidInput({ all: 'true' })).toHaveProperty('error');
  });

  it('el aviso dice cuánto, por cuántas órdenes y de qué dispersión', () => {
    expect(paidNotificationMessage(14, 1, 2500)).toMatch(/^Te pagamos .*2\.500 por 1 pedido de la dispersión #14\.$/);
    expect(paidNotificationMessage(null, 3, 1000)).toMatch(/por 3 pedidos\.$/);
  });

  it('el pago de prueba avisa que la cuenta quedó validada', () => {
    expect(testPaidNotificationMessage(1)).toMatch(/^Recibiste el pago de prueba de .*1: tu cuenta quedó validada/);
  });

  it('una línea marcada por alguien impide regenerar el archivo; las aprobadas de antes no', () => {
    expect(blocksRegeneration([{ paid_batch: null }, { paid_batch: 'lote' }])).toBe(true);
    expect(blocksRegeneration([{ paid_batch: null }])).toBe(false);
  });
});
