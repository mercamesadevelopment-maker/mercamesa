import ExcelJS from 'exceljs';
import { styleHeaderRow } from '@/lib/spreadsheet/workbook';
import { ORDER_PAYOUT_LABEL } from './payment-detail-rules';
import { paymentProviderLabel, paymentStatusLabel } from './payment-labels';
import type { PaymentRow } from './types';

/**
 * El Excel de Contabilidad → Pagos: todas las filas del filtro, no solo la
 * página que se ve, con las mismas etiquetas de la pantalla.
 */

export const PAYMENTS_SHEET_NAME = 'Pagos';

const COLUMNAS: { key: string; header: string; width: number; numFmt?: string }[] = [
  { key: 'fecha', header: 'Fecha', width: 17, numFmt: 'dd/mm/yyyy hh:mm' },
  { key: 'pedido', header: 'Pedido', width: 16 },
  { key: 'cliente', header: 'Cliente', width: 28 },
  { key: 'comercios', header: 'Comercios', width: 32 },
  { key: 'plazas', header: 'Plazas', width: 24 },
  { key: 'medio', header: 'Medio', width: 18 },
  { key: 'proveedor', header: 'Proveedor', width: 14 },
  { key: 'estado', header: 'Estado del pago', width: 15 },
  { key: 'monto', header: 'Monto', width: 14, numFmt: '#,##0' },
  { key: 'dispersion', header: 'Dispersión', width: 18 },
];

export const PAYMENTS_HEADERS = COLUMNAS.map((c) => c.header);

/** Colombia es UTC−5 todo el año. */
const COLOMBIA_OFFSET_MS = 5 * 60 * 60 * 1000;

/**
 * Excel guarda la hora "de pared", sin zona, y exceljs la escribe desde la hora
 * UTC del `Date`: se corre cinco horas para que muestre la hora de Colombia.
 */
export function excelDateColombia(iso: string): Date | null {
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? null : new Date(ms - COLOMBIA_OFFSET_MS);
}

export function paymentExportRow(p: PaymentRow) {
  return {
    fecha: excelDateColombia(p.createdAt),
    pedido: p.orderCode ?? '',
    cliente: p.buyerName ?? '',
    comercios: p.storeNames.join(', '),
    plazas: p.marketplaceNames.join(', '),
    medio: p.method ?? '',
    proveedor: paymentProviderLabel(p.provider),
    estado: paymentStatusLabel(p.status),
    monto: p.amount,
    dispersion: p.payoutState === 'no_aplica' ? '' : ORDER_PAYOUT_LABEL[p.payoutState],
  };
}

export async function buildPaymentsWorkbook(rows: PaymentRow[]): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MercaMesa';
  const sheet = workbook.addWorksheet(PAYMENTS_SHEET_NAME);
  sheet.columns = COLUMNAS.map((c) => ({
    key: c.key,
    header: c.header,
    width: c.width,
    style: c.numFmt ? { numFmt: c.numFmt } : undefined,
  }));
  for (const p of rows) sheet.addRow(paymentExportRow(p));
  styleHeaderRow(sheet, COLUMNAS.length);
  return workbook.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
