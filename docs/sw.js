// 常にネットワークを優先し、つながらないときだけ保存分を使う。
// 「データは新しいのに画面が古い」を防ぐため、キャッシュ優先にはしない。
const C = 'kokuban-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'style.css', 'app.js', 'render.js', 'crypto.js', 'store.js', 'world.js', 'data/key.json']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(C);
    try {
      const r = await fetch(u.href, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (r.ok) c.put(key, r.clone());
      return r;
    } catch (err) {
      const hit = await c.match(key);
      if (!hit) throw err;
      const h = new Headers(hit.headers); h.set('x-from-cache', '1'); // 画面に「保存分」と出すため
      return new Response(hit.body, { status: hit.status, headers: h });
    }
  })());
});
