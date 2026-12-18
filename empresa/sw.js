// Service worker: permite instalar o app e abrir a casca do app sem internet.
// Dados do Supabase nunca são guardados em cache.
const CACHE = 'folha-empresa-v20';
const ARQUIVOS = ['./', 'index.html', 'app.js', 'ponto.js', '../shared/styles.css', '../shared/config.js', '../shared/common.js', '../shared/dp.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.url.includes('supabase')) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
