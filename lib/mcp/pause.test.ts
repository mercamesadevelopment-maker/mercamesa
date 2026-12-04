import { describe, expect, it, vi } from 'vitest';
import { PLATFORM_RUNNING } from '@/lib/platform/platform-status';
import { pauseAwareServer } from './pause';

vi.mock('@/lib/supabase/service', () => ({ createSupabaseServiceClient: () => ({}) }));

/** Un servidor de mentira que guarda el handler de cada herramienta. */
function servidorFalso() {
  const handlers: Record<string, (...args: any[]) => any> = {};
  const server = {
    registerTool(name: string, _config: unknown, handler: (...args: any[]) => any) {
      handlers[name] = handler;
    },
  };
  return { server: server as any, handlers };
}

describe('Carolina con la plataforma en pausa', () => {
  it('en pausa, ninguna herramienta corre y responde el mensaje', async () => {
    const { server, handlers } = servidorFalso();
    const herramienta = vi.fn(async () => ({ content: [] }));
    pauseAwareServer(server, async () => ({ ...PLATFORM_RUNNING, paused: true, publicMessage: 'Volvemos pronto.' }));
    server.registerTool('crear_orden', {}, herramienta);

    const r = await handlers.crear_orden({});
    expect(herramienta).not.toHaveBeenCalled();
    expect(r.isError).toBe(true);
    expect(r.structuredContent).toEqual({
      error: { code: 'PLATAFORMA_EN_PAUSA', message: 'MercaMesa está en pausa en este momento. Volvemos pronto.' },
    });
  });

  it('encendida, la herramienta corre normal', async () => {
    const { server, handlers } = servidorFalso();
    const herramienta = vi.fn(async (x: unknown) => ({ eco: x }));
    pauseAwareServer(server, async () => PLATFORM_RUNNING);
    server.registerTool('productos', {}, herramienta);

    expect(await handlers.productos({ q: 'papa' })).toEqual({ eco: { q: 'papa' } });
  });
});
