import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loadPlatformStatus } from '@/lib/platform/platform-status';
import { canBypassPause } from '@/lib/platform/pause-rules';

/**
 * El estado público de la plataforma: si está en pausa, el motivo y el mensaje
 * para la gente. Lo consultan la pantalla `/pausa`, las pestañas abiertas
 * (`usePlatformPause`) y Parametrización. Sin datos internos.
 *
 * `canManage` dice si quien pregunta es superadmin: el único que entra en pausa
 * y el único que la apaga o la enciende.
 */
export async function GET() {
  const supabase = await createClient();
  const status = await loadPlatformStatus(supabase as any);

  let canManage = false;
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data } = await supabase.from('profiles').select('roles(name)').eq('id', user.id).maybeSingle();
    canManage = canBypassPause((data as any)?.roles?.name);
  }

  return NextResponse.json({ data: { ...status, canManage } }, { headers: { 'Cache-Control': 'no-store' } });
}
