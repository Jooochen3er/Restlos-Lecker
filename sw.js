/* Restlos Lecker – Service Worker
 * Strategie: Netz zuerst (mit 3 s Zeitlimit), sonst Cache.
 * So kommen neue Rezepte und App-Updates sofort an, und offline läuft alles aus dem Cache.
 * VERSION nur erhöhen, wenn sich die Liste der Dateien unten ändert.
 */
const VERSION = 'v3.2.0';
const CACHE = `wochentopf-${VERSION}`;
const WEEKS = [
  'nov_w1', 'nov_w2', 'nov_w3', 'nov_w4',
  'dez_w1', 'dez_w2', 'dez_w3', 'dez_w4',
  'jan_w1', 'jan_w2', 'jan_w3', 'jan_w4',
  'feb_w1', 'feb_w2', 'feb_w3', 'feb_w4'
];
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
  './data/plan.json',
  ...WEEKS.map(w => `./data/weeks/${w}.json`)
];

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

function fromNetwork(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 3000);
    fetch(request).then(res => { clearTimeout(timer); resolve(res); }, err => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fromNetwork(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (cached) return cached;
      if (req.mode === 'navigate') return cache.match('./index.html');
      return Response.error();
    }
  })());
});
