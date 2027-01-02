// Service worker minimal : sans réseau, la page s'ouvre quand même et affiche le message prévu dans index.html.
// Tout le reste est gardé par le cache normal du navigateur, réglé par les en-têtes du serveur.
// Le cache « ia » appartient à src/lib/detect.js : ne pas l'effacer ici, il ferait télécharger l'IA à nouveau.
const CACHE = 'controle-v3'
self.addEventListener('install', (e) => {
  // './' et non './index.html' : Cloudflare redirige ce dernier, et le navigateur refuse une page redirigée.
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('./', { cache: 'reload' }))))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('controle-') && k !== CACHE).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./')))
})
