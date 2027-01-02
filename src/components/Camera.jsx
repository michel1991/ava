import { useEffect, useRef, useState } from 'react'
import { photoProblem } from '../lib/quality.js'

const UNAVAILABLE = 'Caméra indisponible. Utilisez « Choisir une photo ».'
const PROBLEMS = {
  blurry: ['Photo floue', 'Tenez le téléphone à deux mains, sans bouger.'],
  dark: ['Photo trop sombre', 'Allumez une lumière ou déplacez la voiture si possible.'],
}
const MAIN = 'border-taxi bg-taxi text-neutral-900'
const LAYER = 'pointer-events-none absolute inset-0 h-full w-full'

/**
 * Prise de vue avec « calque fantôme » : la photo du contrôle précédent s'affiche
 * en transparence sur l'image de la caméra. On se place pour que les deux se superposent,
 * ce qui rend la comparaison (à l'œil comme par l'IA) bien plus fiable.
 * Sans photo précédente, `outline` montre où placer la voiture.
 *
 * La caméra reste ouverte tant que le composant est affiché : changer de `title` et de `ghost` suffit pour passer à la vue suivante.
 * @param {{
 *   title: string, tip?: string, ghost?: string, outline?: any, onShot: (photo: Blob) => void, onClose: () => void,
 *   review?: boolean, nightOk?: boolean, closeLabel?: string, onSkip?: () => void,
 * }} props `review` : montrer la photo avec « Garder » et « Reprendre » avant de la donner à `onShot`, et avertir si elle est floue ou trop sombre
 */
export default function Camera({ ghost, outline, title, tip, onShot, onClose, review = false, nightOk = false, closeLabel = 'Annuler', onSkip }) {
  const video = useRef(/** @type {HTMLVideoElement} */ (null))
  const [err, setErr] = useState('')
  const [opacity, setOpacity] = useState(0.35)
  const [frame, setFrame] = useState(/** @type {{ w: number, h: number }} */ (null)) // taille de l'image de la caméra ; change quand le téléphone tourne
  const [old, setOld] = useState(/** @type {{ src: string, wide?: boolean }} */ (null)) // photo précédente, une fois chargée ; `wide` absent : illisible
  const [photo, setPhoto] = useState(/** @type {{ blob: Blob, url: string, broken?: boolean, problem?: string }} */ (null)) // à garder ou à reprendre

  useEffect(() => {
    let stream
    let closed = false
    const stop = () => stream?.getTracks().forEach((t) => t.stop())
    function start() {
      if (!navigator.mediaDevices) return setErr(UNAVAILABLE)
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
        .then((s) => {
          stream = s
          if (closed) return stop() // fermé avant l'accord de la personne
          if (video.current) video.current.srcObject = s
        })
        .catch(() => setErr(UNAVAILABLE))
    }
    // Un appel ou une autre appli entre deux vues peut couper la caméra : la rouvrir au retour.
    const onShow = () => document.visibilityState === 'visible' && stream?.getTracks().every((t) => t.readyState === 'ended') && start()
    start()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      closed = true
      stop()
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
  const url = photo?.url
  useEffect(() => () => url && URL.revokeObjectURL(url), [url])

  const shownAt = useRef(0)
  function take(/** @type {Blob} */ blob) {
    if (!review) return onShot(blob)
    shownAt.current = performance.now()
    setPhoto({ blob, url: URL.createObjectURL(blob) })
    // Un échec ici n'est pas grave : la photo reste, sans avertissement.
    photoProblem(blob, nightOk).then((problem) => problem && setPhoto((p) => (p?.blob === blob ? { ...p, problem } : p)), () => {})
  }
  function shoot() {
    const v = video.current
    if (!v?.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    c.toBlob((b) => b && take(b), 'image/jpeg', 0.9)
  }
  function keep() {
    if (performance.now() - shownAt.current < 600) return // double appui sur le déclencheur
    setPhoto(null)
    onShot(photo.blob)
  }
  const measure = () => video.current?.videoWidth && setFrame({ w: video.current.videoWidth, h: video.current.videoHeight })

  const previous = old?.src === ghost ? old : null
  const drawn = outline && frame && (!ghost || (previous && previous.wide === undefined))
  // Dans le même sens que la photo précédente, sinon les deux ne se superposent pas. Sans elle, une voiture tient mieux en largeur.
  const wide = previous?.wide ?? (drawn ? true : undefined)
  const turn = frame && wide !== undefined && wide !== frame.w > frame.h

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-white landscape:flex-row">
      <div className="flex items-center gap-3 p-3 landscape:w-36 landscape:shrink-0 landscape:flex-col landscape:items-stretch landscape:justify-between">
        <div className="flex-1" role="status">
          <b className="text-lg">{title}</b>
          <div className="text-sm text-neutral-300">{tip}</div>
        </div>
        <button className="btn" onClick={onClose}>{closeLabel}</button>
      </div>
      <div className="relative min-h-0 min-w-0 flex-1">
        <video ref={video} autoPlay playsInline muted onLoadedMetadata={measure} onResize={measure} className="absolute inset-0 h-full w-full object-contain" />
        {ghost && (
          <img src={ghost} alt="" className={`${LAYER} object-contain`} style={{ opacity }}
            onLoad={({ currentTarget: i }) => setOld({ src: ghost, wide: i.naturalWidth > i.naturalHeight })} onError={() => setOld({ src: ghost })} />
        )}
        {drawn && (
          // Même cadre que l'image de la caméra, puis le contour au milieu, aussi grand que possible.
          <svg aria-hidden="true" viewBox={`0 0 ${frame.w} ${frame.h}`} className={LAYER}>
            <svg width={frame.w} height={frame.h} viewBox="0 0 160 120" fill="none" strokeLinejoin="round">
              <g stroke="#000" strokeWidth="2.4" opacity=".5">{outline}</g>
              <g stroke="#fff" strokeWidth="1.2">{outline}</g>
            </svg>
          </svg>
        )}
        {turn && !photo && (
          <p role="status" className="absolute inset-x-3 top-3 mx-auto max-w-sm rounded-xl bg-taxi px-3 py-2 text-center text-neutral-900">
            <b className="block">Tournez le téléphone {wide ? 'à l’horizontale' : 'à la verticale'}</b>
            <span className="text-sm">L’écran ne tourne pas ? Activez la rotation automatique.</span>
          </p>
        )}
        {err && !photo && <p role="alert" className="absolute inset-x-4 top-4 rounded-lg bg-alert p-3 font-semibold">{err}</p>}
        {photo && (
          <div className="absolute inset-0 bg-black">
            <img src={photo.url} alt={`Photo prise : ${title}`} onError={() => setPhoto({ ...photo, broken: true })} className="h-full w-full object-contain" />
            {photo.broken && <p role="alert" className="absolute inset-x-4 top-4 rounded-lg bg-alert p-3 font-semibold">Cette photo ne peut pas être lue. Reprenez-la.</p>}
            {photo.problem && (
              <p role="alert" className="absolute inset-x-3 top-3 mx-auto max-w-sm rounded-xl bg-taxi px-3 py-2 text-center text-neutral-900">
                <b className="block text-lg">{PROBLEMS[photo.problem][0]}</b>
                {PROBLEMS[photo.problem][1]}
              </p>
            )}
          </div>
        )}
      </div>
      {photo ? (
        // Plus haut que la barre du bas : un double appui sur le dernier « Garder » ne doit pas changer de page et perdre les photos.
        <div className="grid grid-cols-2 gap-3 p-4 pb-20 landscape:pb-4 landscape:w-44 landscape:shrink-0 landscape:grid-cols-1 landscape:content-center">
          <button className={`btn min-h-14 text-lg ${photo.problem ? MAIN : ''}`} onClick={() => setPhoto(null)}>Reprendre</button>
          <button className={`btn min-h-14 px-2 text-lg leading-tight ${photo.problem ? '' : MAIN}`} disabled={photo.broken} onClick={keep}>{photo.problem ? 'Garder quand même' : 'Garder'}</button>
        </div>
      ) : (
        <div className="grid gap-3 p-4 landscape:w-44 landscape:shrink-0 landscape:content-center">
          {ghost && (
            <label className="flex items-center gap-3 text-sm landscape:grid landscape:gap-1">
              Photo précédente
              <input type="range" min="0" max="0.8" step="0.05" value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="min-w-0 flex-1 accent-taxi" />
            </label>
          )}
          {/* « Passer » à gauche : un double appui sur « Garder », à droite, ne doit pas sauter la vue suivante. */}
          <div className="flex items-center justify-center gap-3 landscape:flex-col">
            {onSkip && <button className="btn min-w-0 flex-1 px-2 leading-tight landscape:flex-none" onClick={onSkip}>Passer</button>}
            <button onClick={shoot} disabled={!!err || !frame} aria-label="Prendre la photo" className="h-18 w-18 shrink-0 rounded-full border-4 border-white bg-taxi disabled:opacity-30" />
            <label className="btn min-w-0 flex-1 cursor-pointer px-2 text-center leading-tight landscape:flex-none">
              Choisir une photo
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files[0] && take(e.target.files[0])} />
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
