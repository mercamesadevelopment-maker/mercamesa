import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { buildPaymentsWorkbook, paymentExportRow, PAYMENTS_HEADERS, PAYMENTS_SHEET_NAME } from './payments-workbook';
import type { PaymentRow } from './types';

const pago: PaymentRow = {
  id: 'p1',
  // 02:15 UTC del 3 de diciembre = 21:15 del 2 de diciembre en Colombia.
  createdAt: '2026-12-03T02:15:00Z',
  orderId: 'o1',
  orderCode: 'MM-2026-001100',
  buyerName: 'Cliente Prueba',
  storeNames: ['Alikamp', 'Decorarte'],
  marketplaceNames: ['Plaza Uno'],
  provider: 'zonapagos',
  method: 'PSE',
  status: 'approved',
  amount: 106418,
  payoutState: 'pendiente',
};

describe('paymentExportRow', () => {
  it('etiquetas en español y fecha en hora de Colombia', () => {
    const fila = paymentExportRow(pago);
    expect(fila).toMatchObject({
      pedido: 'MM-2026-001100',
      comercios: 'Alikamp, Decorarte',
      proveedor: 'ZonaPagos',
      estado: 'Aprobado',
      monto: 106418,
      dispersion: 'Por dispersar',
    });
    expect(fila.fecha?.toISOString()).toBe('2026-12-02T21:15:00.000Z');
  });

  it('un intento rechazado no tiene dispersión', () => {
    expect(paymentExportRow({ ...pago, status: 'rejected', payoutState: 'no_aplica' })).toMatchObject({
      estado: 'Rechazado',
      dispersion: '',
    });
  });
});

describe('buildPaymentsWorkbook', () => {
  it('se vuelve a leer: encabezado, monto como número', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await buildPaymentsWorkbook([pago, { ...pago, id: 'p2', amount: 5000 }]));
    const hoja = wb.getWorksheet(PAYMENTS_SHEET_NAME)!;
    expect((hoja.getRow(1).values as unknown[]).slice(1)).toEqual(PAYMENTS_HEADERS);
    expect(hoja.rowCount).toBe(3);
    const monto = hoja.getRow(2).getCell(9);
    expect(monto.value).toBe(106418);
    expect(monto.numFmt).toBe('#,##0');
  });
});
