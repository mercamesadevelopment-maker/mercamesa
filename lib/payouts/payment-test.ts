import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import { estadoDePrueba, type EstadoDePrueba, type LineaDeCuenta } from './payment-test-rules';
import { llaveListaParaPagar } from './breb-key';

export interface CuentaConPrueba {
  bankAccountId: string;
  storeId: string;
  storeName: string;
  estado: EstadoDePrueba;
  /** Una cuenta bancaria siempre; una llave Bre-B, solo si BBVA ya la inscribió. */
  llaveInscrita: boolean;
}

/**
 * El estado del pago de prueba de las cuentas verificadas y vigentes. Con
 * `storeIds`, solo las de esos comercios.
 */
export async function loadPaymentTestStatus(
  service: SupabaseClient<any>,
  storeIds?: string[]
): Promise<CuentaConPrueba[]> {
  const cuentas = await fetchAllRows<any>((from, to) => {
    const q = service
      .from('store_bank_accounts')
      .select('id, store_id, payment_method, status, is_current, bank_beneficiary_status, stores ( name )')
      .eq('status', 'verified')
      .eq('is_current', true);
    return (storeIds ? q.in('store_id', storeIds) : q).range(from, to);
  });
  if (cuentas.length === 0) return [];

  const lineas = await fetchAllRows<any>((from, to) =>
    service
      .from('payout_items')
      .select('bank_account_id, is_test, paid_at, failed_at, payouts!inner ( status )')
      .in('bank_account_id', cuentas.map((c) => c.id))
      .range(from, to)
  );

  const porCuenta = new Map<string, LineaDeCuenta[]>();
  for (const l of lineas) {
    const lista = porCuenta.get(l.bank_account_id) ?? [];
    lista.push({ isTest: l.is_test, paidAt: l.paid_at, failedAt: l.failed_at, payoutStatus: l.payouts?.status ?? '' });
    porCuenta.set(l.bank_account_id, lista);
  }

  return cuentas
    .map((c) => ({
      bankAccountId: c.id,
      storeId: c.store_id,
      storeName: c.stores?.name ?? 'Comercio',
      estado: estadoDePrueba(porCuenta.get(c.id) ?? []),
      llaveInscrita: llaveListaParaPagar({
        paymentMethod: c.payment_method,
        status: c.status,
        isCurrent: c.is_current,
        bankBeneficiaryStatus: c.bank_beneficiary_status,
      }),
    }))
    .sort((a, b) => a.storeName.localeCompare(b.storeName, 'es'));
}
