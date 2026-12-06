// Lager for dårlig nett. Siden lagres på telefonen første gang den åpnes, så den åpner også når nettet er tregt eller borte.
// Ingen opplysninger sendes noe sted, og ingenting annet enn Kiras egne filer lagres.
//
// Regler:
//  - Selve siden (HTML): alltid fra nettet først, så nye utgaver kommer med en gang. Lageret brukes bare når nettet ikke svarer innen 4 sekunder.
//  - /assets/ (skript og stil, filnavnet skifter når innholdet skifter): fra lageret når det finnes.
//  - Bilder og ikoner: fra lageret med en gang, og hentes på nytt i bakgrunnen til neste besøk.
//  - Lyd, 3D-modellen og alt fra andre nettsteder (kampene) røres ikke.
const CACHE = 'kira-1';
const WAIT = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

const ok = res => res && res.ok && res.type === 'basic';
const keep = (key, res) => caches.open(CACHE).then(c => c.put(key, res)).catch(() => { /* fullt lager: siden virker uten */ });

/** Høyst 8 skript- og stilfiler i lageret, så gamle utgaver ikke hoper seg opp. De eldste går først. */
const trim = () => caches.open(CACHE).then(c => c.keys().then(keys => {
  const a = keys.filter(k => new URL(k.url).pathname.startsWith('/assets/'));
  return Promise.all(a.slice(0, Math.max(0, a.length - 8)).map(k => c.delete(k)));
})).catch(() => {});

function page(e, url) {
  const key = url.origin + url.pathname; // uten ?-delen, så /all/?v=2 og /all/ er samme side
  const net = fetch(e.request).then(res => { if (ok(res)) e.waitUntil(keep(key, res.clone())); return res; });
  const stored = caches.match(key);
  const slow = new Promise(done => setTimeout(done, WAIT)).then(() => stored);
  // Nettet vinner hvis det svarer i tide. Ellers lageret, og finnes ikke siden der, ventes det på nettet likevel.
  return Promise.race([net.catch(() => null), slow]).then(res => res || stored.then(s => s || net));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/audio/') || p.startsWith('/models/') || p === '/sw.js') return;

  if (req.mode === 'navigate') { e.respondWith(page(e, url)); return; }
  if (p.startsWith('/assets/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (ok(res)) e.waitUntil(keep(req, res.clone()).then(trim)); return res; })));
    return;
  }
  if (p.startsWith('/img/') || p.startsWith('/icons/') || p === '/favicon.svg') {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => { if (ok(res)) e.waitUntil(keep(req, res.clone())); return res; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    }));
  }
});
