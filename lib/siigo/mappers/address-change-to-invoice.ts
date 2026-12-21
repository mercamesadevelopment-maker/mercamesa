import type { SupabaseClient } from '@supabase/supabase-js';
import { SIIGO_FV_DOCUMENT_ID, SIIGO_MAIL_SEND, SIIGO_SELLER_ID, SIIGO_STAMP_SEND, toSiigoPaymentTypeId } from '../config';
import type { SiigoInvoicePayload } from '../types';
import { SiigoDataError, loadOrderInvoiceContext, todayInBogota, type OrderInvoiceContext } from './order-to-invoice';

/**
 * La factura de la diferencia del domicilio de un cambio de dirección
 * (`siigo_address_change_invoices`). Va aparte de la del pedido, que ya se
 * emitió: una sola línea «Domicilio» por lo que se pagó, al mismo comprador y
 * con el mismo centro de costo.
 */
export interface AddressChangeInvoiceContext {
  changeId: string;
  orderCode: string;
  amount: number;
  paymentMethod: string | null;
  costCenterId: number;
  deliveryProductCode: string;
  buyer: OrderInvoiceContext['buyer'];
}

export async function loadAddressChangeInvoiceContext(
  supabase: SupabaseClient<any>,
  changeId: string
): Promise<AddressChangeInvoiceContext> {
  const { data: cambio, error } = await supabase
    .from('order_address_changes')
    .select('id, order_id, difference, payments ( status, payment_method )')
    .eq('id', changeId)
    .maybeSingle();
  if (error || !cambio) throw new SiigoDataError(`No se encontró el cambio de dirección ${changeId}.`);

  const pedido = await loadOrderInvoiceContext(supabase, cambio.order_id);
  const pago = ((cambio as any).payments ?? []).find((p: any) => p.status === 'approved');

  return {
    changeId: cambio.id,
    orderCode: pedido.orderCode,
    amount: Number(cambio.difference),
    paymentMethod: pago?.payment_method ?? null,
    costCenterId: pedido.costCenterId,
    deliveryProductCode: pedido.deliveryProductCode,
    buyer: pedido.buyer,
  };
}

/** Clave de idempotencia de Siigo (30 letras y números): el pedido y el cambio. */
export function addressChangeIdempotencyKey(orderCode: string, changeId: string): string {
  const limpio = (v: string) => v.replace(/[^A-Za-z0-9]/g, '');
  return `${limpio(orderCode)}CD${limpio(changeId)}`.slice(0, 30);
}

export function buildAddressChangeInvoicePayload(ctx: AddressChangeInvoiceContext): SiigoInvoicePayload {
  const valor = Math.round(ctx.amount * 100) / 100;
  if (!(valor > 0)) throw new SiigoDataError('El cambio de dirección no cobró nada: no lleva factura.');
  if (!ctx.deliveryProductCode) {
    throw new SiigoDataError(
      'No hay código de Siigo para «Domicilio». Configúralo en Parametrización → Tarifas y Comisiones.'
    );
  }

  const fecha = todayInBogota();
  return {
    document: { id: SIIGO_FV_DOCUMENT_ID },
    date: fecha,
    customer: { identification: ctx.buyer.identification, branch_office: '0' },
    seller: SIIGO_SELLER_ID,
    stamp: { send: SIIGO_STAMP_SEND },
    mail: { send: SIIGO_MAIL_SEND },
    observations: `Pedido ${ctx.orderCode} - cambio de dirección - Mercamesa`,
    cost_center: ctx.costCenterId,
    items: [{ code: ctx.deliveryProductCode, description: 'Domicilio', quantity: 1, taxed_price: valor }],
    // Mismo vencimiento que la factura del pedido: ya está pagado.
    payments: [{ id: toSiigoPaymentTypeId(ctx.paymentMethod), value: valor, due_date: fecha }],
  };
}
