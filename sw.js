/* Restlos Lecker – Service Worker
 * Strategie „sofort aus dem Speicher, im Hintergrund aktualisieren“ (stale-while-revalidate):
 * Die App startet ohne Wartezeit aus dem Cache. Gleichzeitig wird im Hintergrund nachgesehen,
 * ob es eine neuere Fassung gibt. Wenn ja, wird sie gespeichert und die App bekommt Bescheid.
 * VERSION nur erhöhen, wenn neue Dateien in PRECACHE dazukommen.
 */
const VERSION = 'v6.0.0';
const CACHE = `wochentopf-${VERSION}`;
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './js/app.js',
  './vendor/Sortable.min.js',
  './fonts/roboto-slab-latin-700-normal.woff2',
  './fonts/roboto-slab-latin-800-normal.woff2',
  './icons/logo-pot.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/favicon-48.png',
  './data/bundle.json'
];
// Dateien, bei deren Änderung die offene App einen Hinweis bekommt
const WATCH = /\/(index\.html|js\/app\.js|css\/app\.css|data\/bundle\.json)$|\/$/;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => (k.startsWith('wochentopf-') || k.startsWith('kochbox-cache')) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function notify(url) {
  const clients = await self.clients.matchAll({ type: 'window' });
  clients.forEach(c => c.postMessage({ type: 'updated', url }));
}

function sameVersion(a, b) {
  const ea = a.headers.get('etag'), eb = b.headers.get('etag');
  if (ea && eb) return ea === eb;
  const la = a.headers.get('last-modified'), lb = b.headers.get('last-modified');
  if (la && lb) return la === lb;
  return a.headers.get('content-length') === b.headers.get('content-length');
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const key = req.mode === 'navigate' ? './index.html' : req;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' || url.pathname.endsWith('bundle.json') });
    const network = fetch(req, { cache: 'no-cache' }).then(async res => {
      if (res && res.ok && res.type === 'basic') {
        const changed = cached && !sameVersion(cached, res);
        await cache.put(key, res.clone());
        if (changed && WATCH.test(url.pathname)) notify(url.pathname);
      }
      return res;
    }).catch(() => null);
    if (cached) { event.waitUntil(network); return cached; }
    const res = await network;
    return res || Response.error();
  })());
});
