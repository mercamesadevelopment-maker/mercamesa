import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import { calcularElegibilidad, EXPLICACION_DESCARTE, type RazonDescarte } from './build-draft';
import { payoutDeliveryAmount } from '@/lib/delivery/own-delivery';

/**
 * El estado de cuenta de una tienda para el chat del tendero
 * (`liquidacion_del_tendero`): lo vendido, lo pagado y lo que viene.
 *
 * Lo pendiente sale de `calcularElegibilidad`, la misma regla del borrador de
 * los martes y jueves: el tendero ve exactamente lo que se le va a pagar y, de
 * lo que no, por qué.
 *
 * A la tienda se le paga el valor de sus productos (`store_orders.subtotal`):
 * lo de MercaMesa (domicilio y gastos) lo paga el comprador aparte. El sistema
 * no calcula retenciones: no se inventan.
 */

/** Los días en que se arma la liquidación (`cron.schedule('payouts_draft', '0 11 * * 2,4')`): martes y jueves. */
const DIAS_DE_LIQUIDACION = [2, 4];

/** La próxima fecha de liquidación, en hora de Colombia, como `YYYY-MM-DD`. Hoy cuenta si es martes o jueves. */
export function nextPayoutDate(now: Date = new Date()): string {
  const bogota = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  for (let i = 0; i < 7; i++) {
    const d = new Date(bogota.getTime() + i * 24 * 60 * 60 * 1000);
    if (DIAS_DE_LIQUIDACION.includes(d.getUTCDay())) return d.toISOString().slice(0, 10);
  }
  return bogota.toISOString().slice(0, 10);
}

export interface StoreStatement {
  from: string;
  to: string;
  sold: { orders: number; amount: number };
  /** Lo que MercaMesa marcó como pagado en el periodo, por dispersión. */
  paid: { amount: number; payouts: { date: string | null; amount: number }[] };
  /** En una dispersión aprobada que todavía no se marca como pagada, sin importar el periodo. */
  inProcess: { orders: number; amount: number };
  nextPayout: {
    date: string;
    amount: number;
    orders: number;
    discounts: number;
  };
  held: { reason: string; explanation: string; orders: number; amount: number }[];
  withholdings: null;
  note: string;
}

/** Agrupa lo retenido por razón. Sin base. */
export function groupHeld(descartados: { reason: RazonDescarte; amount: number }[]) {
  const porRazon = new Map<RazonDescarte, { orders: number; amount: number }>();
  for (const d of descartados) {
    const g = porRazon.get(d.reason) ?? { orders: 0, amount: 0 };
    g.orders += 1;
    g.amount += d.amount;
    porRazon.set(d.reason, g);
  }
  return [...porRazon.entries()].map(([reason, g]) => ({ reason, explanation: EXPLICACION_DESCARTE[reason], ...g }));
}

/**
 * Lo pagado, por dispersión, con la fecha del último pago marcado. Y lo que está
 * en una dispersión aprobada sin marcar. Sin base.
 */
export function groupPaid(
  pagadas: { amount: number | string; payout_id: string; paid_at: string | null }[],
  sinMarcar: { amount: number | string; store_order_id: string | null }[]
): Pick<StoreStatement, 'paid' | 'inProcess'> {
  const porPago = new Map<string, { date: string | null; amount: number }>();
  for (const i of pagadas) {
    const p = porPago.get(i.payout_id) ?? { date: null, amount: 0 };
    p.amount += Number(i.amount);
    if (i.paid_at && (!p.date || i.paid_at > p.date)) p.date = i.paid_at;
    porPago.set(i.payout_id, p);
  }
  return {
    paid: {
      amount: [...porPago.values()].reduce((s, p) => s + p.amount, 0),
      payouts: [...porPago.values()].sort((a, b) => String(a.date).localeCompare(String(b.date))),
    },
    inProcess: {
      orders: sinMarcar.filter((i) => i.store_order_id).length,
      amount: sinMarcar.reduce((s, i) => s + Number(i.amount), 0),
    },
  };
}

export async function loadStoreStatement(
  service: SupabaseClient<any>,
  storeId: string,
  range: { from: string; to: string }
): Promise<StoreStatement> {
  const hasta = `${range.to}T23:59:59.999-05:00`;
  const desde = `${range.from}T00:00:00-05:00`;

  const [vendidos, pagos, sinMarcar, elegibilidad] = await Promise.all([
    fetchAllRows<any>((from, to) =>
      service
        .from('store_orders')
        .select('subtotal, orders!inner ( payment_status, client_id, delivery_mode, store_delivery_fee, store_delivery_collection )')
        .eq('store_id', storeId)
        .eq('status', 'delivered')
        .eq('orders.payment_status', 'approved')
        .is('orders.client_id', null)
        .gte('created_at', desde)
        .lte('created_at', hasta)
        .range(from, to)
    ),
    fetchAllRows<any>((from, to) =>
      service
        .from('payout_items')
        .select('amount, payout_id, paid_at, payouts!inner ( status )')
        .eq('store_id', storeId)
        .eq('payouts.status', 'approved')
        .gte('paid_at', desde)
        .lte('paid_at', hasta)
        .range(from, to)
    ),
    fetchAllRows<any>((from, to) =>
      service
        .from('payout_items')
        .select('amount, store_order_id, payouts!inner ( status )')
        .eq('store_id', storeId)
        .eq('payouts.status', 'approved')
        .is('paid_at', null)
        .range(from, to)
    ),
    calcularElegibilidad(service, storeId),
  ]);

  const { paid, inProcess } = groupPaid(pagos, sinMarcar);

  const descuentos = elegibilidad.cargos.reduce((s, c) => s + c.amount, 0);

  return {
    from: range.from,
    to: range.to,
    sold: { orders: vendidos.length, amount: vendidos.reduce((s, v) => s + Number(v.subtotal ?? 0) + payoutDeliveryAmount(v.orders ?? {}), 0) },
    paid,
    inProcess,
    nextPayout: {
      date: nextPayoutDate(),
      amount: elegibilidad.total,
      orders: elegibilidad.elegibles.length,
      discounts: descuentos,
    },
    held: groupHeld(elegibilidad.descartados),
    withholdings: null,
    note:
      'Al comercio se le paga el valor de sus productos; el domicilio y los gastos de MercaMesa los paga el comprador aparte. ' +
      'Si el comercio entrega con su propio domiciliario y el comprador pagó ese domicilio con el pedido, también se le paga completo, sin comisión. ' +
      'La liquidación se arma los martes y jueves. «Pagado» es lo que MercaMesa ya marcó como pagado por el banco; «en proceso», ' +
      'lo que está en una liquidación aprobada que el banco todavía no confirma. Este cálculo no incluye retenciones.',
  };
}
