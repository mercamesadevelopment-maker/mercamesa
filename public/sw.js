/*
 * Service worker de MercaMesa.
 *
 * Mínimo a propósito: existe para que el sitio se pueda instalar como app y
 * para mostrar una pantalla propia cuando no hay internet. No guarda ningún
 * dato del negocio —precios, inventario, pedidos, sesión—, así que nadie puede
 * ver un precio o un estado desactualizado.
 *
 * - Al instalarse guarda solo la pantalla sin conexión y su ícono.
 * - Al abrir una página con el equipo sin red, muestra esa pantalla.
 * - Con red, no se mete en la navegación: si la página no carga por otra razón
 *   (el reloj del equipo adelantado hace ver vencido el certificado, un
 *   antivirus, un bloqueo de la red), el navegador muestra su propio aviso, que
 *   dice la causa. Antes todo error salía como «Sin conexión» y despistaba.
 * - El ícono de esa pantalla sale de lo guardado si la red falla.
 * - Todo lo demás (API, Supabase, imágenes, archivos de Next) no lo toca.
 *
 * Al cambiar algo de lo guardado, subir la versión: al activarse se borran las
 * cachés anteriores. Las pruebas están en `sw.test.ts`.
 */
const CACHE = 'mercamesa-offline-v3';
const OFFLINE_URL = '/offline.html';
const OFFLINE_ICON = '/icons/icon-192.png';
const PRECACHE = [OFFLINE_URL, OFFLINE_ICON];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function fromCache(path) {
  const cache = await caches.open(CACHE);
  return (await cache.match(path)) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.mode === 'navigate') {
    // Con red, el navegador se encarga solo y muestra el error verdadero.
    if (self.navigator.onLine !== false) return;
    event.respondWith(fetch(request).catch(() => fromCache(OFFLINE_URL)));
    return;
  }

  const url = new URL(request.url);
  if (request.method === 'GET' && url.origin === self.location.origin && url.pathname === OFFLINE_ICON) {
    event.respondWith(fetch(request).catch(() => fromCache(OFFLINE_ICON)));
  }
});
