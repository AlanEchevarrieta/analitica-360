// Service Worker seguro para Analítica 360:
// 1. CacheFirst únicamente para /_next/static/* (inmutables con hash) y assets públicos del manifest.
// 2. NetworkFirst solo para navegaciones GET dentro del panel (nunca /api, /sign-in, /sign-up, /admin ni terceros).
// 3. No hace skipWaiting silencioso mientras hay pestañas abiertas; espera mensaje { type: "SKIP_WAITING" }.

const CACHE_STATIC = "a360-static-v1";
const CACHE_PAGES = "a360-pages-v1";
const ASSETS_PUBLICOS = new Set([
  "/manifest.json",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-192.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
]);
const RUTAS_EXCLUIDAS = ["/api/", "/gw", "/sign-in", "/sign-up", "/admin", "/ticket/", "/bienvenida", "/elegir-empresa", "/aprobar"];

self.addEventListener("install", () => {
  // No forzamos skipWaiting automático para no mezclar chunks de builds distintos en pestañas activas.
});

self.addEventListener("activate", (event) => {
  const validos = new Set([CACHE_STATIC, CACHE_PAGES]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !validos.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || ASSETS_PUBLICOS.has(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_STATIC).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh.ok && fresh.type === "basic") {
          void cache.put(req, fresh.clone());
        }
        return fresh;
      }),
    );
    return;
  }

  if (req.mode !== "navigate") return;
  if (RUTAS_EXCLUIDAS.some((p) => url.pathname.startsWith(p))) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic" && !res.redirected) {
          const copia = res.clone();
          void caches.open(CACHE_PAGES).then((cache) => cache.put(req, copia));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_PAGES);
        return (
          (await cache.match(req)) ||
          (await cache.match("/ventas/nueva")) ||
          (await cache.match("/inicio")) ||
          Response.error()
        );
      }),
  );
});
