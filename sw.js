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
// Pictures are in 64 packs (p00.bin to p63.bin). A picture's pack is known from its name, see scripts/web.py.
const NP = 64, busy = new Map();
const packOf = h => 'p' + String(parseInt(h.slice(0, 4), 16) % NP).padStart(2, '0') + '.bin';
async function getPack(f, base) {
  const r = await fetch(base + f, { cache: 'no-cache' }); if (!r.ok) throw new Error('http ' + r.status);
  const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), ix = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const c = await caches.open(IMG), out = {};
  await Promise.all(Object.entries(ix).map(async ([h, [o, z]]) => {
    out[h] = new Blob([new Uint8Array(b, 4 + n + o, z)], { type: 'image/webp' });
    await c.put(base + 'pic/' + h + '.webp', new Response(out[h], { headers: { 'Content-Type': 'image/webp' } })).catch(() => {}); // storage full: still show it
  }));
  return out;
}
async function picture(url, base) {
  const old = await (await caches.open(IMG)).match(url); if (old) return old;
  const h = url.slice(base.length + 4).split('.')[0], f = packOf(h);
  if (!busy.has(f)) busy.set(f, getPack(f, base).finally(() => busy.delete(f)));
  try { const b = (await busy.get(f))[h]; return b ? new Response(b, { headers: { 'Content-Type': 'image/webp' } }) : new Response('', { status: 404 }); } catch (e) { return new Response('', { status: 504 }); }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location).href;
  if (e.request.method !== 'GET' || !u.href.startsWith(base)) return;
  const f = u.href.slice(base.length).split(/[?#]/)[0];
  if (f === 'pic/ok') e.respondWith(new Response('c109'));
  else if (f.startsWith('pic/')) e.respondWith(picture(base + f, base));
  else if (e.request.mode === 'navigate' && (f === '' || f === 'index.html')) e.respondWith(fresh(e.request, base));
  else if (FILES.includes(f)) e.respondWith(fresh(e.request, base + f));
});
