import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database_generated';
import { marcarVisto } from './tours';

type Client = SupabaseClient<Database>;

/**
 * Guarda un recorrido guiado como visto en el perfil del usuario. Va con el
 * cliente de su sesión: la política `profiles_update_own` no deja tocar otra
 * fila. Devuelve cómo quedó la lista.
 */
export async function guardarRecorridoVisto(supabase: Client, userId: string, clave: string): Promise<string[]> {
  const { data, error } = await supabase.from('profiles').select('onboarding_seen').eq('id', userId).single();
  if (error) throw error;
  const vistos = marcarVisto(data?.onboarding_seen ?? [], clave);
  if (vistos.length !== (data?.onboarding_seen ?? []).length) {
    const { error: errUpdate } = await supabase.from('profiles').update({ onboarding_seen: vistos }).eq('id', userId);
    if (errUpdate) throw errUpdate;
  }
  return vistos;
}
