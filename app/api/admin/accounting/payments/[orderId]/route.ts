import { NextResponse } from 'next/server';
import { accountingAuth, serverError } from '@/lib/accounting/route-helpers';
import { loadPaymentDetail } from '@/lib/accounting/payment-detail';

/** El detalle de un pago: el cobro, cada comercio, las devoluciones y a dónde fue la plata. */
export async function GET(_request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  try {
    const auth = await accountingAuth('read');
    if ('error' in auth) return auth.error;
    const { orderId } = await params;
    const detail = await loadPaymentDetail(auth.service, orderId);
    if (!detail) return NextResponse.json({ error: 'El pedido no existe.' }, { status: 404 });
    return NextResponse.json({ data: detail });
  } catch (error) {
    return serverError('admin/accounting/payments/[orderId] GET', error);
  }
}
