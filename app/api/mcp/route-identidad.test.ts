import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Sin base: se reemplaza cómo se busca al usuario, para ver por cuál camino entra.
const identidad = vi.hoisted(() => ({
  identifyById: vi.fn(async (_s: unknown, id: string) => ({
    ok: true,
    user: { userId: id, fullName: `por-id:${id}`, role: 'buyer', stores: [], marketplaces: [] },
  })),
  identifyByPhone: vi.fn(async (_s: unknown, tel: string) => ({
    ok: true,
    user: { userId: 'x', fullName: `por-telefono:${tel}`, role: 'buyer', stores: [], marketplaces: [] },
  })),
}));
vi.mock('@/lib/mcp/identity', async (original) => ({ ...(await original<object>()), ...identidad }));
// La plataforma encendida: `estado_de_la_plataforma` sin pausa.
vi.mock('@/lib/supabase/service', () => ({
  createSupabaseServiceClient: () => ({ rpc: async () => ({ data: null, error: null }) }),
}));

const { POST } = await import('./route');
const TOKEN = 't'.repeat(48);

const identificar = (cabeceras: Record<string, string> = {}) =>
  POST(
    new Request('http://localhost/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${TOKEN}`,
        ...cabeceras,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'identificar_usuario', arguments: { telefono: '3009999999' } },
      }),
    })
  );

describe('/api/mcp con el chat de Carolina dentro de MercaMesa', () => {
  beforeEach(() => vi.stubEnv('METEOR_MCP_TOKEN', TOKEN));
  afterEach(() => vi.unstubAllEnvs());

  it('con X-Meteor-Verified-User, la herramienta identifica por ese id y dice que es el chat web', async () => {
    const texto = await (await identificar({ 'X-Meteor-Verified-User': 'u-1' })).text();
    expect(texto).toContain('por-id:u-1');
    expect(texto).toContain('chat_web');
    expect(identidad.identifyByPhone).not.toHaveBeenCalled();
  });

  it('sin la cabecera, como por WhatsApp', async () => {
    const texto = await (await identificar()).text();
    expect(texto).toContain('por-telefono:3009999999');
    expect(texto).toContain('whatsapp');
  });
});
