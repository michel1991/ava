// Service worker minimal : l'appli s'ouvre même avec un réseau faible.
// Pages : réseau d'abord, cache en secours. Fichiers statiques et modèle IA : cache d'abord.
const CACHE = 'controle-v2'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'])))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return // Supabase, CDN : pas de cache ici
  if (url.pathname.endsWith('/config.js')) return // configuration : toujours la version du serveur
  // Sur Kubernetes, Supabase répond à la même adresse que le site : ne jamais garder ses réponses.
  if (/^\/(auth|rest|storage|functions)\//.test(url.pathname)) return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')))
    return
  }
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone()))
          return res
        })
    )
  )
})
