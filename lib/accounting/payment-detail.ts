import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import { loadPeopleNames } from './context';
import {
  chargeLines,
  moneyFlow,
  payoutState,
  storeEntitlement,
  type DetailMoney,
  type PayoutLink,
} from './payment-detail-rules';
import type { PaymentDetail } from './types';

const n = (v: unknown) => Number(v ?? 0) || 0;

const ORDER_COLUMNS =
  'id, code, created_at, status, payment_status, buyer_id, client_id, subtotal, service_commission_amount, messages_amount, ' +
  'platform_commission_amount, delivery_fee, delivery_mode, store_delivery_fee, store_delivery_collection, ' +
  'address_change_fee, discount, total, credit_applied';

const toLink = (i: any): PayoutLink => ({
  consecutive: i.payouts?.consecutive ?? null,
  status: i.payouts?.status ?? '',
  paidAt: i.paid_at ?? null,
});

/**
 * Todo lo que pasó con la plata de un pedido: el cobro, cada comercio con su
 * historial y su dispersión, las devoluciones y el saldo a favor. Con la llave
 * de servicio: quien llama ya comprobó el permiso de Contabilidad.
 */
export async function loadPaymentDetail(service: SupabaseClient<any>, orderId: string): Promise<PaymentDetail | null> {
  const { data: o } = await service.from('orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle();
  if (!o) return null;
  const order = o as any;

  const [parts, items, attempts, refunds] = await Promise.all([
    fetchAllRows<any>((from, to) =>
      service.from('store_orders').select('id, code, store_id, status, subtotal, stores ( name )').eq('order_id', orderId).range(from, to)
    ),
    fetchAllRows<any>((from, to) =>
      service
        .from('order_items')
        .select('catalog_name, unit_name, quantity, unit_price, total_price, store_products ( store_id )')
        .eq('order_id', orderId)
        .range(from, to)
    ),
    fetchAllRows<any>((from, to) =>
      service.from('payments').select('created_at, provider, status, amount, payment_method_label').eq('order_id', orderId).range(from, to)
    ),
    fetchAllRows<any>((from, to) =>
      service
        .from('order_refunds')
        .select(
          'id, created_at, store_order_id, store_id, scope, liable, method, status, origin, products_amount, ' +
            'service_commission_amount, platform_commission_amount, messages_amount, delivery_amount, total_amount, stores ( name )'
        )
        .eq('order_id', orderId)
        .range(from, to)
    ),
  ]);

  const partIds = parts.map((p) => p.id);
  const refundIds = refunds.map((r) => r.id);

  const [history, charges, credit] = await Promise.all([
    partIds.length
      ? fetchAllRows<any>((from, to) =>
          service
            .from('store_order_status_history')
            .select('store_order_id, status, notes, is_reversal, created_at')
            .in('store_order_id', partIds)
            .order('created_at')
            .range(from, to)
        )
      : [],
    refundIds.length
      ? fetchAllRows<any>((from, to) =>
          service.from('store_charges').select('id, refund_id, amount, voided_at').in('refund_id', refundIds).range(from, to)
        )
      : [],
    fetchAllRows<any>((from, to) => {
      const filtro = refundIds.length ? `order_id.eq.${orderId},refund_id.in.(${refundIds.join(',')})` : `order_id.eq.${orderId}`;
      return service
        .from('buyer_credit_movements')
        .select('created_at, kind, amount, orders ( code )')
        .or(filtro)
        .order('created_at')
        .range(from, to);
    }),
  ]);

  const chargeIds = charges.map((c) => c.id);
  const payoutItems = [
    ...(partIds.length
      ? await fetchAllRows<any>((from, to) =>
          service
            .from('payout_items')
            .select('store_order_id, store_charge_id, paid_at, payouts ( consecutive, status )')
            .in('store_order_id', partIds)
            .range(from, to)
        )
      : []),
    ...(chargeIds.length
      ? await fetchAllRows<any>((from, to) =>
          service
            .from('payout_items')
            .select('store_order_id, store_charge_id, paid_at, payouts ( consecutive, status )')
            .in('store_charge_id', chargeIds)
            .range(from, to)
        )
      : []),
  ];

  const money: DetailMoney = {
    subtotal: n(order.subtotal),
    serviceCommission: n(order.service_commission_amount),
    messages: n(order.messages_amount),
    platformCommission: n(order.platform_commission_amount),
    deliveryFee: n(order.delivery_fee),
    storeDeliveryInTotal:
      order.delivery_mode === 'store' && order.store_delivery_collection === 'mercamesa' ? n(order.store_delivery_fee) : 0,
    storeDeliveryOutside:
      order.delivery_mode === 'store' && order.store_delivery_collection === 'outside' ? n(order.store_delivery_fee) : 0,
    addressChangeFee: n(order.address_change_fee),
    discount: n(order.discount),
    total: n(order.total),
    creditApplied: n(order.credit_applied),
  };

  const detailParts = parts.map((p) => {
    const links = payoutItems.filter((i) => i.store_order_id === p.id).map(toLink);
    return {
      id: p.id,
      code: p.code ?? null,
      storeName: p.stores?.name ?? 'Comercio',
      status: p.status,
      subtotal: n(p.subtotal),
      entitlement: storeEntitlement({ status: p.status, subtotal: n(p.subtotal) }, parts.length === 1 ? money.storeDeliveryInTotal : 0),
      payoutState: payoutState(links),
      payouts: links,
      // Por su estado o por su historial: los pedidos viejos no siempre tienen historial.
      dispatched:
        ['dispatched', 'delivered', 'returned'].includes(p.status) ||
        history.some(
          (h) => h.store_order_id === p.id && !h.is_reversal && (h.status === 'dispatched' || h.status === 'delivered')
        ),
      items: items
        .filter((i) => i.store_products?.store_id === p.store_id)
        .map((i) => ({
          name: i.catalog_name,
          quantity: n(i.quantity),
          unit: i.unit_name,
          unitPrice: n(i.unit_price),
          total: n(i.total_price),
        })),
      history: history
        .filter((h) => h.store_order_id === p.id)
        .map((h) => ({ status: h.status, at: h.created_at, reversal: !!h.is_reversal, notes: h.notes ?? null })),
    };
  });

  const detailRefunds = refunds.map((r) => {
    const cargo = charges.find((c) => c.refund_id === r.id);
    return {
      id: r.id,
      createdAt: r.created_at,
      storeOrderId: r.store_order_id ?? null,
      storeName: r.stores?.name ?? null,
      scope: r.scope,
      status: r.status,
      origin: r.origin ?? null,
      method: r.method,
      liable: r.liable,
      products: n(r.products_amount),
      serviceCommission: n(r.service_commission_amount),
      platformCommission: n(r.platform_commission_amount),
      messages: n(r.messages_amount),
      delivery: n(r.delivery_amount),
      total: n(r.total_amount),
      charge: cargo
        ? {
            amount: n(cargo.amount),
            voided: !!cargo.voided_at,
            payouts: payoutItems.filter((i) => i.store_charge_id === cargo.id).map(toLink),
          }
        : null,
    };
  });

  const nombres = await loadPeopleNames(service, [order.buyer_id], [order.client_id]);

  return {
    order: {
      id: order.id,
      code: order.code ?? null,
      createdAt: order.created_at,
      status: order.status,
      paymentStatus: order.payment_status,
      buyerName: nombres.get(order.client_id ?? order.buyer_id) ?? null,
      inStore: !!order.client_id,
    },
    money,
    charges: chargeLines(money),
    attempts: attempts
      .map((a) => ({
        createdAt: a.created_at,
        provider: a.provider,
        status: a.status,
        amount: n(a.amount),
        method: a.payment_method_label ?? null,
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    parts: detailParts,
    refunds: detailRefunds,
    credit: credit.map((c) => ({ createdAt: c.created_at, kind: c.kind, amount: n(c.amount), orderCode: c.orders?.code ?? null })),
    flow: moneyFlow(money, detailParts, detailRefunds, { paid: order.payment_status === 'approved' }),
  };
}
