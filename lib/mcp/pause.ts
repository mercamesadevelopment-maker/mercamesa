import type { McpServer } from '@modelcontextprotocol/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { loadPlatformStatus, type PlatformStatus } from '@/lib/platform/platform-status';
import { pauseApiMessage } from '@/lib/platform/pause-rules';
import { fail } from './result';

type LoadStatus = () => Promise<PlatformStatus>;

const estadoVigente: LoadStatus = () => loadPlatformStatus(createSupabaseServiceClient() as any);

/**
 * Con la plataforma en pausa, Carolina tampoco opera: toda herramienta responde
 * `PLATAFORMA_EN_PAUSA` con el mensaje público, sin consultar ni escribir nada.
 * `initialize` y `tools/list` siguen respondiendo, para que Meteor no lo tome
 * como una caída.
 *
 * Envuelve `registerTool` del servidor antes de registrar las herramientas, así
 * una herramienta nueva queda cubierta sin acordarse de nada.
 */
export function pauseAwareServer(server: McpServer, loadStatus: LoadStatus = estadoVigente): McpServer {
  const registrar = server.registerTool.bind(server) as (...args: any[]) => any;
  (server as any).registerTool = (name: string, config: unknown, handler: (...args: any[]) => any) =>
    registrar(name, config, async (...args: any[]) => {
      const status = await loadStatus();
      if (status.paused) return fail('PLATAFORMA_EN_PAUSA', pauseApiMessage(status.publicMessage));
      return handler(...args);
    });
  return server;
}
