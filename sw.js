// Raise this number whenever a file changes, so devices pick up the new version.
const CACHE = 'word-catcher-v2'
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'cloud.js', 'config.js', 'text.js', 'flag-ko.svg', 'flag-ja.svg', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  // Other apps on this github.io address have caches too: only clear our own.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('word-catcher-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit || fetch(e.request)))
})
