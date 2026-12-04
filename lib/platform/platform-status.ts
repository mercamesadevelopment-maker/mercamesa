import type { SupabaseClient } from '@supabase/supabase-js';
import { canBypassPause, pauseApiMessage, type PauseInput } from './pause-rules';

/** El estado público de la plataforma: lo que devuelve `estado_de_la_plataforma()`. */
export interface PlatformStatus {
  paused: boolean;
  reason: string | null;
  publicMessage: string | null;
  expectedBackAt: string | null;
  pausedSince: string | null;
}

export const PLATFORM_RUNNING: PlatformStatus = {
  paused: false,
  reason: null,
  publicMessage: null,
  expectedBackAt: null,
  pausedSince: null,
};

/**
 * Cuánto se guarda el estado en memoria. El proxy lo consulta en cada petición:
 * sin esto serían una consulta más por cada imagen, página y llamada. El costo
 * es que apagar o encender tarda hasta este tiempo en verse en otro servidor.
 */
const CACHE_MS = 10_000;
let cache: { status: PlatformStatus; at: number } | null = null;

/**
 * El estado vigente. Si la consulta falla, la plataforma se toma como encendida:
 * una falla de la base no debe dejar a todos frente a la pantalla de pausa. El
 * trigger de `orders` sigue frenando los pedidos si de verdad está en pausa.
 */
export async function loadPlatformStatus(supabase: SupabaseClient<any>): Promise<PlatformStatus> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.status;

  const { data, error } = await supabase.rpc('estado_de_la_plataforma');
  if (error) {
    console.error('No se pudo leer el estado de la plataforma:', error.message);
    return cache?.status ?? PLATFORM_RUNNING;
  }

  const row = (Array.isArray(data) ? data[0] : data) as Record<string, any> | undefined;
  const status: PlatformStatus = row
    ? {
        paused: Boolean(row.paused),
        reason: row.reason ?? null,
        publicMessage: row.public_message ?? null,
        expectedBackAt: row.expected_back_at ?? null,
        pausedSince: row.paused_since ?? null,
      }
    : PLATFORM_RUNNING;

  cache = { status, at: Date.now() };
  return status;
}

/** Olvida el estado guardado: después de apagar o encender, este servidor lo ve de una vez. */
export function forgetPlatformStatus() {
  cache = null;
}

export interface PauseHistoryEntry {
  id: string;
  paused: boolean;
  reason: string | null;
  publicMessage: string | null;
  expectedBackAt: string | null;
  internalNote: string | null;
  createdAt: string;
  changedByName: string | null;
}

const HISTORY_SELECT = '*, profiles ( full_name )';

function toEntry(row: any): PauseHistoryEntry {
  return {
    id: row.id,
    paused: row.paused,
    reason: row.reason,
    publicMessage: row.public_message,
    expectedBackAt: row.expected_back_at,
    internalNote: row.internal_note,
    createdAt: row.created_at,
    changedByName: row.profiles?.full_name ?? null,
  };
}

/** El historial de encendidos y apagados, el más reciente primero. Con la llave de servicio. */
export async function loadPauseHistory(service: SupabaseClient<any>, limit = 50): Promise<PauseHistoryEntry[]> {
  const { data, error } = await service
    .from('platform_pause_history')
    .select(HISTORY_SELECT)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toEntry);
}

/** Apaga la plataforma. Con la llave de servicio, después de comprobar que es superadmin. */
export async function pausePlatform(
  service: SupabaseClient<any>,
  actorId: string,
  input: PauseInput
): Promise<PauseHistoryEntry> {
  const { data, error } = await service
    .from('platform_pause_history')
    .insert({
      paused: true,
      reason: input.reason,
      public_message: input.publicMessage,
      expected_back_at: input.expectedBackAt,
      internal_note: input.internalNote,
      changed_by: actorId,
    })
    .select(HISTORY_SELECT)
    .single();
  if (error) throw new Error(error.message);
  forgetPlatformStatus();
  return toEntry(data);
}

/** Vuelve a encender la plataforma. */
export async function resumePlatform(
  service: SupabaseClient<any>,
  actorId: string,
  internalNote: string | null
): Promise<PauseHistoryEntry> {
  const { data, error } = await service
    .from('platform_pause_history')
    .insert({ paused: false, internal_note: internalNote, changed_by: actorId })
    .select(HISTORY_SELECT)
    .single();
  if (error) throw new Error(error.message);
  forgetPlatformStatus();
  return toEntry(data);
}

/**
 * Si la plataforma está en pausa y la persona no es superadmin, el mensaje con
 * el que se le niega el paso. `null` si puede seguir. Para el ingreso y para lo
 * que se hace en nombre de alguien (crear un pedido).
 */
export async function pauseBlockFor(
  service: SupabaseClient<any>,
  userId: string | null | undefined
): Promise<string | null> {
  const status = await loadPlatformStatus(service);
  if (!status.paused) return null;

  if (userId) {
    const { data } = await service.from('profiles').select('roles(name)').eq('id', userId).maybeSingle();
    if (canBypassPause((data as any)?.roles?.name)) return null;
  }
  return pauseApiMessage(status.publicMessage);
}
