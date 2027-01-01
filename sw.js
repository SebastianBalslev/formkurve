// Gør appen brugbar uden net. Henter altid nyeste version først og bruger den gemte, når der ikke er forbindelse.
const CACHE = 'formkurve-v4';
const FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'vendor/fit-file-parser.js', ...['app', 'garmin', 'analyse', 'plan', 'program', 'grafer', 'dato', 'lager', 'normalize', 'fit', 'unzip'].map((f) => `src/${f}.js`)];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
// GitHub Pages deler adresse med TriQuest: slet kun vores egne gamle caches.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('formkurve-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('snapshot.json')) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, k))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
