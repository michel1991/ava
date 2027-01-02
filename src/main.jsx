import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { installErrorReporter } from './lib/errorReporter.js'
import { ErrorBoundary } from './modules/shared/ui/components.jsx'
import './index.css'

// Une page ouverte avant une mise en ligne demande des fichiers qui n'existent plus : on recharge, une seule fois.
addEventListener('vite:preloadError', (e) => {
  if (sessionStorage.getItem('reloaded-for-update')) return
  // Contrôle en cours : recharger perdrait les photos. Seule l'IA se charge sur cet écran, et il affiche lui-même l'échec.
  if (location.hash.endsWith('/nouveau')) return
  sessionStorage.setItem('reloaded-for-update', '1')
  e.preventDefault()
  location.reload()
})

// Sans config.js, l'appli s'ouvrirait en mode démo et une saisie serait perdue : index.html affiche un message à la place.
if (globalThis.APP_CONFIG) {
  installErrorReporter()
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>
  )
}

// Appli installable (PWA) : le service worker n'est actif qu'en production.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
