import type { SupabaseClient } from '@supabase/supabase-js';
import { loadPayoutSettings } from './settings';
import { loadPaymentTestStatus } from './payment-test';
import { listaParaPrueba } from './payment-test-rules';
import { SinPedidosError } from './build-draft';

export interface PruebaCreada {
  payoutId: string;
  accounts: number;
  amount: number;
  totalAmount: number;
}

/**
 * La dispersión de prueba: un borrador con una línea del monto de prueba para
 * cada cuenta verificada que nunca recibió un pago confirmado. Se aprueba, se
 * sube al banco y se marca como cualquier otra; pagada, valida la cuenta.
 *
 * El índice `payout_items_prueba_activa` impide dos pruebas vivas para la misma
 * cuenta aunque dos personas la generen a la vez.
 */
export async function construirPruebas(
  service: SupabaseClient<any>,
  generatedBy: string | null
): Promise<PruebaCreada> {
  const settings = await loadPayoutSettings(service);
  // Una llave Bre-B sin inscribir espera: el banco rechazaría su prueba.
  const cuentas = (await loadPaymentTestStatus(service)).filter(listaParaPrueba);
  if (cuentas.length === 0) {
    throw new SinPedidosError(
      'No hay cuentas por probar: todas están validadas, tienen una prueba en curso o son llaves Bre-B que falta inscribir en el banco.'
    );
  }

  const total = settings.testAmount * cuentas.length;
  const { data: payout, error } = await service
    .from('payouts')
    .insert({
      kind: 'test',
      status: 'draft',
      scheduled_for: new Date().toISOString().slice(0, 10),
      settings_id: settings.id,
      total_amount: total,
      items_count: cuentas.length,
      generated_by: generatedBy,
      generated_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  if (error || !payout) throw new Error(`No se pudo crear la dispersión de prueba: ${error?.message}`);

  const { error: itemsError } = await service.from('payout_items').insert(
    cuentas.map((c) => ({
      payout_id: payout.id,
      is_test: true,
      store_id: c.storeId,
      bank_account_id: c.bankAccountId,
      amount: settings.testAmount,
    }))
  );
  if (itemsError) {
    await service.from('payouts').delete().eq('id', payout.id);
    throw new Error(
      itemsError.message.includes('payout_items_prueba_activa')
        ? 'Otra dispersión de prueba tomó estas cuentas mientras se armaba esta. Vuelve a intentarlo.'
        : `No se pudieron registrar las cuentas: ${itemsError.message}`
    );
  }

  return { payoutId: payout.id, accounts: cuentas.length, amount: settings.testAmount, totalAmount: total };
}
