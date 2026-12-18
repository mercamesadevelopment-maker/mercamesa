import type { SupabaseClient } from '@supabase/supabase-js';
import { VENTANA_POR_DEFECTO_MIN } from './address-change-rules';

/**
 * Los minutos que tiene el comprador, después de pagar, para cambiar la
 * dirección de entrega (Parametrización → Cambio de dirección).
 *
 * Histórico append-only, como los plazos de PQRSF: la fila más reciente manda.
 * La migración sembró una; si falta, se usa el valor acordado (5).
 */
export async function loadAddressChangeWindow(service: SupabaseClient<any>): Promise<number> {
  const { data, error } = await service
    .from('address_change_settings_history')
    .select('window_minutes')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`No se pudo leer el tiempo para cambiar la dirección: ${error.message}`);
  return data?.window_minutes ?? VENTANA_POR_DEFECTO_MIN;
}
