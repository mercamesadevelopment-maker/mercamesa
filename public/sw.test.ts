import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

/**
 * El service worker (`public/sw.js`) corre en el navegador, sin módulos. Acá se
 * ejecuta en un contexto aparte con `self`, `caches` y `fetch` de mentira, y se
 * le mandan peticiones como las que le llegarían.
 */
const source = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://www.mercamesa.com';

function loadWorker({ onLine, network }: { onLine: boolean; network: 'ok' | 'falla' }) {
  const listeners: Record<string, (event: any) => void> = {};
  const guardado: Record<string, string> = {
    '/offline.html': 'pantalla sin conexión',
    '/icons/icon-192.png': 'ícono',
  };
  const fetch = vi.fn(async (request: any) => {
    if (network === 'falla') throw new TypeError('Failed to fetch');
    return { body: `red:${request.url}` };
  });
  const caches = {
    open: async () => ({ match: async (path: string) => (guardado[path] ? { body: guardado[path] } : undefined) }),
  };
  const self = {
    addEventListener: (type: string, fn: (event: any) => void) => (listeners[type] = fn),
    navigator: { onLine },
    location: { origin: ORIGIN },
  };
  runInNewContext(source, { self, caches, fetch, URL, Response: { error: () => ({ body: 'error' }) } });

  /** Manda una petición; devuelve lo que respondió el worker, o `null` si no se metió. */
  async function pedir(path: string, mode = 'no-cors') {
    let respuesta: Promise<any> | null = null;
    listeners.fetch({
      request: { url: `${ORIGIN}${path}`, mode, method: 'GET' },
      respondWith: (p: Promise<any>) => (respuesta = p),
    });
    return respuesta ? (await respuesta).body : null;
  }
  return { pedir, fetch };
}

describe('service worker', () => {
  it('con red no se mete en la navegación: el navegador muestra el error verdadero', async () => {
    // Caso real: el reloj del equipo adelantado un año hacía ver vencido el
    // certificado, y la gente veía «Sin conexión» con internet funcionando.
    const sw = loadWorker({ onLine: true, network: 'falla' });
    expect(await sw.pedir('/', 'navigate')).toBeNull();
  });

  it('sin red muestra la pantalla sin conexión', async () => {
    const sw = loadWorker({ onLine: false, network: 'falla' });
    expect(await sw.pedir('/stores', 'navigate')).toBe('pantalla sin conexión');
  });

  it('sin red, si la página sí llega, la muestra', async () => {
    const sw = loadWorker({ onLine: false, network: 'ok' });
    expect(await sw.pedir('/', 'navigate')).toBe(`red:${ORIGIN}/`);
  });

  it('el ícono de la pantalla sale de lo guardado si la red falla', async () => {
    const sw = loadWorker({ onLine: false, network: 'falla' });
    expect(await sw.pedir('/icons/icon-192.png')).toBe('ícono');
  });

  it('no toca lo demás', async () => {
    const sw = loadWorker({ onLine: false, network: 'falla' });
    expect(await sw.pedir('/api/orders')).toBeNull();
    expect(await sw.pedir('/_next/static/chunk.js')).toBeNull();
    expect(sw.fetch).not.toHaveBeenCalled();
  });
});
