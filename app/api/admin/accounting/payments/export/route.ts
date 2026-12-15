import { NextResponse } from 'next/server';
import { accountingRequest, serverError } from '@/lib/accounting/route-helpers';
import { parsePaymentFilters } from '@/lib/accounting/filters';
import { loadPaymentRows } from '@/lib/accounting/payments';
import { buildPaymentsWorkbook } from '@/lib/accounting/payments-workbook';

/** El Excel de la pestaña Pagos: todas las filas de los filtros, sin paginar. */
export async function GET(request: Request) {
  try {
    const r = await accountingRequest(request);
    if ('error' in r) return r.error;
    const { service, filters, scope, stores } = r.ctx;
    const rows = await loadPaymentRows(
      service,
      filters,
      parsePaymentFilters(new URL(request.url).searchParams),
      scope,
      stores
    );
    const buffer = await buildPaymentsWorkbook(rows);
    const fecha = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="pagos-${fecha}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return serverError('admin/accounting/payments/export GET', error);
  }
}
