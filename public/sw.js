// Service worker minimal : sans réseau, la page s'ouvre quand même et affiche le message prévu dans index.html.
// Tout le reste est gardé par le cache normal du navigateur, réglé par les en-têtes du serveur.
const CACHE = 'controle-v3'
self.addEventListener('install', (e) => {
  // './' et non './index.html' : Cloudflare redirige ce dernier, et le navigateur refuse une page redirigée.
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('./', { cache: 'reload' }))))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})
// Notifications : le contenu vient de src/modules/notifications/domain/notification.js.
self.addEventListener('push', (e) => {
  const { title, body, tag, url } = e.data.json()
  e.waitUntil(self.registration.showNotification(title, { body, tag, icon: './icon-192.png', data: { url } }))
  // L'appli ouverte met « À faire » à jour tout de suite (TasksProvider.jsx).
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pages) => pages.forEach((p) => p.postMessage({ refresh: true }))))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const { url } = e.notification.data
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([page]) => {
      if (!page) return self.clients.openWindow(`./${url}`)
      page.postMessage({ open: url }) // reçu par src/main.jsx : l'appli déjà ouverte n'est pas rechargée
      return page.focus()
    })
  )
})
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./')))
})
