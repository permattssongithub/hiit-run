/* SUFFR – service worker.
   Höj siffran i CACHE varje gång en fil ändras, och lägg nya filer i FILES,
   annars ligger den gamla versionen kvar i telefonen. */
const CACHE = 'hiitrun-v23';
const FILES = [
  './',
  './index.html',
  './klassisk.html',
  './js/v2/data.js',
  './js/v2/logik.js',
  './js/schema.js',
  './js/kontroll.js',
  './js/ovningar.js',
  './js/bibliotek.js',
  './js/diagnos.js',
  './js/k3.js',
  './js/lagring.js',
  './js/logglagring.js',
  './js/aterstall.js',
  './js/migrering.js',
  './js/lista.js',
  './js/app.js',
  './js/faser.js',
  './js/visning.js',
  './js/knappar.js',
  './js/tempo.js',
  './js/ljud.js',
  './js/version.js',
  './js/resultat.js',
  './js/kontroll-resultat.js',
  './js/kontroll-set.js',
  './js/utfort.js',
  './js/utkastlagring.js',
  './js/pagaende.js',
  './js/slutvy.js',
  './js/logg.js',
  './js/loggvy.js',
  './js/sok.js',
  './js/redigera.js',
  './js/editor.js',
  './js/synk.js',
  './js/synkkonfig.js',
  './js/sandning.js',
  './js/slumpa.js',
  './js/koppling.js',
  './js/dagens.js',
  './js/klocka.js',
  './js/skarm.js',
  './pass/schema.json',
  './pass/ovningar.json',
  './pass/bibliotek.json',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Cache först: appen startar direkt och funkar utan täckning i trädgården.
   Hämtar ändå nytt i bakgrunden så nästa start är uppdaterad. */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
