// Offline support: page and data come from the network first (2.5 s limit), pictures from the phone first.
const SHELL = 'c109-shell', IMG = 'c109-img', FILES = ['./', 'data.json', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function fresh(req, key) {
  const c = await caches.open(SHELL);
  const net = fetch(req).then(async r => { if (r.ok && !r.redirected) await c.put(key, r.clone()); return r; });
  net.catch(() => {});
  const old = await c.match(key);
  if (!old) return net;
  const late = new Promise(done => setTimeout(done, self.navigator.onLine === false ? 0 : 2500, old));
  return Promise.race([net.then(r => r.ok ? r : old, () => old), late]);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location).href;
  if (e.request.method !== 'GET' || !u.href.startsWith(base)) return;
  const f = u.href.slice(base.length).split(/[?#]/)[0];
  if (f.startsWith('img/')) e.respondWith(caches.open(IMG).then(c => c.match(u.href)).then(r => r || fetch(e.request)));
  else if (e.request.mode === 'navigate' && (f === '' || f === 'index.html')) e.respondWith(fresh(e.request, base));
  else if (FILES.includes(f)) e.respondWith(fresh(e.request, base + f));
});
