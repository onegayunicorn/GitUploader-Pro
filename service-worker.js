const CACHE_NAME = 'gituploader-shell-v5';
const APP_SHELL = ['./', './index.html', './styles.css', './src/styles/pagesBuilder.css', './main.js', './devtools.js', './pages-builder.js', './src/publish/pagesPublish.js', './src/builder/pagesServerBuilder.js', './src/config/virtualHost.js', './src/lib/oscillator.js', './publish.js', './hosted-localization.js', './locales/en.json', './src/i18n/pagesBuilder.json', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('./index.html')));
    return;
  }
  const url = new URL(request.url);
  if (APP_SHELL.some((item) => new URL(item, self.registration.scope).pathname === url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
  }
});
