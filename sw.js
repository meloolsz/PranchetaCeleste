/* Prancheta Celeste — service worker.
   Arquivos do jogo: rede primeiro (o código novo entra assim que existe) com cópia guardada para jogar
   sem internet. Escudos, fotos e fontes: cópia guardada primeiro, atualizada em segundo plano.
   As buscas de notícias reais nunca são guardadas. */
const APP = 'prancheta-app-v2', MEDIA = 'prancheta-media-v2', MEDIA_MAX = 600;
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(APP);
    const res = await fetch('./', { cache: 'no-store' });
    const html = await res.clone().text();
    await c.put('./', res);
    const urls = [...html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|svg|webmanifest)(?:\?v=\d+)?)"/g)].map((m) => m[1]);
    await Promise.all([...new Set(urls)].map((u) => fetch(u, { cache: 'no-store' }).then((r) => r.ok && c.put(u, r)).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![APP, MEDIA].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});
async function trim() {
  const c = await caches.open(MEDIA); const keys = await c.keys();
  for (let i = 0; i < keys.length - MEDIA_MAX; i++) await c.delete(keys[i]);
}
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (u.pathname.includes('/sons/')) return; // áudio usa pedidos parciais
    e.respondWith((async () => {
      try {
        const res = await fetch(r);
        if (res.ok) { const c = await caches.open(APP); c.put(r, res.clone()); }
        return res;
      } catch (err) {
        const c = await caches.open(APP);
        return (await c.match(r)) || (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' && (await c.match('./'))) || Response.error();
      }
    })());
    return;
  }
  if (r.destination === 'image' || r.destination === 'font' || u.hostname === 'fonts.googleapis.com') {
    e.respondWith((async () => {
      const c = await caches.open(MEDIA); let hit = await c.match(r);
      if (hit && hit.type === 'opaque' && r.mode === 'cors') hit = null; // o card do resultado precisa da cópia com CORS
      const net = fetch(r).then((res) => { if (res.ok || res.type === 'opaque') { c.put(r, res.clone()); trim(); } return res; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
  }
});
