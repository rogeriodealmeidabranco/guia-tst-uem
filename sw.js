// Rede primeiro (todos recebem o banco novo ao abrir); sem internet, usa a cópia salva.
const CACHE = 'guia-tst-1';
const BASE = ['./', 'index.html', 'estilo.css', 'app.js', 'manifest.webmanifest', 'dados/questoes.json', 'dados/conteudo.json', 'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('guia-tst-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request.url, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request.url, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
