import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetch-all';

/** Un renglón del borrador con la cuenta a la que apunta. */
export interface ItemConCuenta {
  storeName: string;
  account: { status: string | null; is_current: boolean | null } | null;
}

/**
 * Los comercios del borrador cuya cuenta ya no está vigente y verificada: se le
 * pidió al comercio que la corrigiera, o la cambió después de armarse el
 * borrador. Aprobar les pagaría a un dato marcado como malo.
 */
export function storesWithUnverifiedAccount(items: ItemConCuenta[]): string[] {
  const malos = new Set<string>();
  for (const i of items) {
    if (i.account?.status !== 'verified' || !i.account?.is_current) malos.add(i.storeName);
  }
  return [...malos].sort((a, b) => a.localeCompare(b, 'es'));
}

export function unverifiedAccountsMessage(stores: string[]): string {
  const lista = stores.join(', ');
  return stores.length === 1
    ? `La cuenta bancaria de ${lista} ya no está verificada: se pidió corregirla o cambió. Anula este borrador para que el siguiente lo deje por fuera hasta que se verifique.`
    : `Las cuentas bancarias de ${lista} ya no están verificadas: se pidió corregirlas o cambiaron. Anula este borrador para que el siguiente los deje por fuera hasta que se verifiquen.`;
}

/** Lee el borrador y dice qué comercios tienen la cuenta sin verificar. */
export async function loadUnverifiedPayoutStores(service: SupabaseClient<any>, payoutId: string): Promise<string[]> {
  const filas = await fetchAllRows<any>((from, to) =>
    service
      .from('payout_items')
      .select('stores!inner ( name ), store_bank_accounts!inner ( status, is_current )')
      .eq('payout_id', payoutId)
      .range(from, to)
  );
  return storesWithUnverifiedAccount(
    filas.map((f) => ({ storeName: f.stores?.name ?? 'Comercio', account: f.store_bank_accounts ?? null }))
  );
}
