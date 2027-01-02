import { useState } from 'react'
import url from '../assets/controler-un-vehicule.mp4?url'
import { download } from '../lib/download.js'
import { reportError } from '../lib/errorReporter.js'

export const VIDEO_BYTES = 731961 // affiché avant de télécharger ; vérifié par tests/help.test.js
const SIZE = (VIDEO_BYTES / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })

// Gardée tant que l'appli est ouverte : revoir la vidéo ne télécharge rien.
let loading = null
// En entier avant de jouer : pas d'arrêts en 3G, et Safari refuse de lire une adresse dont le serveur n'envoie pas de morceaux (« Range »).
const load = (onBytes) =>
  (loading ??= download(url, { bytes: VIDEO_BYTES, onBytes }).then(
    (data) => URL.createObjectURL(new Blob([data], { type: 'video/mp4' })),
    (e) => {
      loading = null
      throw e
    }
  ))

/** La vidéo de l'aide. Rien n'est téléchargé avant que la personne appuie. */
export default function HelpVideo() {
  const [src, setSrc] = useState('')
  const [percent, setPercent] = useState(/** @type {number} */ (null)) // null : pas de téléchargement en cours
  const [failed, setFailed] = useState(false)

  const show = () => {
    setFailed(false)
    setPercent(0)
    load((n) => setPercent(Math.floor((n / VIDEO_BYTES) * 100)))
      .then(setSrc, (e) => (reportError(e), setFailed(true)))
      .finally(() => setPercent(null))
  }

  // Le texte est aussi à l'écran, pour qui n'a pas le son. Si le navigateur refuse de lancer le son tout seul (iPhone), la personne touche « lecture ».
  if (src) return <video src={src} controls autoPlay playsInline className="mx-auto max-h-[75dvh] max-w-full rounded-xl" aria-label="Vidéo : faire un contrôle en 5 étapes" />
  return (
    <div className="grid gap-2">
      <button type="button" className="btn text-lg" disabled={percent !== null} onClick={show}>
        {percent !== null ? `Téléchargement : ${percent}\u00a0%` : failed ? 'Réessayer la vidéo' : `▶\ufe0e Voir la vidéo (${SIZE}\u00a0Mo)`}
      </button>
      {!failed && <p className="muted text-center">Avec le son. Le texte est aussi à l’écran.</p>}
      {failed && <p role="alert" className="font-semibold text-alert">La vidéo n’a pas pu être téléchargée. Le guide ci-dessous dit la même chose.</p>}
    </div>
  )
}
