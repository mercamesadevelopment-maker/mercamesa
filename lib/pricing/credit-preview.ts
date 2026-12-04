/**
 * Cuánto saldo a favor se usa y cuánto queda por pagar, como lo muestra la
 * canasta antes de crear el pedido.
 *
 * Es la misma regla de la base (`reserve_order_credit`): se aparta
 * `least(saldo, total)`. La pasarela cobra después `total - credit_applied`,
 * leído del pedido (`supabase/functions/_shared/zonapagos-cobro.ts`), así que lo
 * que el comprador ve aquí es lo que le llega a ZonaPagos.
 */
export function creditPreview(
  total: number,
  balance: number,
  useCredit: boolean
): { creditToApply: number; totalToPay: number } {
  const t = Math.max(0, Number(total) || 0);
  const saldo = Math.max(0, Number(balance) || 0);
  const creditToApply = useCredit ? Math.min(saldo, t) : 0;
  return { creditToApply, totalToPay: t - creditToApply };
}
