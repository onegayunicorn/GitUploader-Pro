const CACHE_NAME = 'gituploader-shell-v11';
const APP_SHELL = ['./', './index.html', './prompt-engine.html', './prompt-engine.css', './prompt-engine.js', './src/prompt-engine/pipeline.js', './src/prompt-engine/promptEngine.js', './src/prompt-engine/sourcePipeline.js', './local-ai.html', './local-ai.css', './local-ai.js', './src/local-ai/inference.js', './src/local-ai/kernel.wgsl', './src/local-ai/model.json', './src/local-ai/ethics.json', './styles.css', './src/styles/pagesBuilder.css', './main.js', './devtools.js', './pages-builder.js', './src/publish/pagesPublish.js', './src/builder/pagesServerBuilder.js', './src/config/virtualHost.js', './src/lib/oscillator.js', './publish.js', './hosted-localization.js', './locales/en.json', './src/i18n/pagesBuilder.json', './manifest.webmanifest', './icon.svg'];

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
    event.respondWith(fetch(request).catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html'))));
    return;
  }
  const url = new URL(request.url);
  if (APP_SHELL.some((item) => new URL(item, self.registration.scope).pathname === url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
  }
});
