// Service worker: app installabile e utilizzabile offline + ricezione di contenuti condivisi da altre app
// (Android: "Condividi → FarmaScudo" su screenshot, foto, video, testi e link).
const CACHE = 'farmascudo-v5';
const ASSETS = ['./', 'index.html', 'styles.css', 'app.js', 'shots.js', 'game.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'lib/data.js', 'lib/blocklist.js', 'lib/engine.js', 'lib/products.js', 'lib/education.js', 'lib/offers.js', 'lib/samples.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'fs-share').map(k => caches.delete(k))))));

async function receiveShare(request) {
  const form = await request.formData();
  const file = form.get('media');
  const c = await caches.open('fs-share');
  const meta = { title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '', name: file && file.name };
  await c.put('/__fs_shared_meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
  if (file && file.size) await c.put('/__fs_shared_file', new Response(file, { headers: { 'Content-Type': file.type } }));
  return Response.redirect('./#scan?shared=1', 303);
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) return e.respondWith(receiveShare(e.request));
  if (e.request.method !== 'GET') return;
  // Rete prima (dati sempre aggiornati), cache come riserva offline.
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && url.origin === location.origin && !url.pathname.startsWith('/api/')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
