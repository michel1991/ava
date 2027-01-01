import { useEffect, useRef, useState } from 'react'

// Prise de vue avec « calque fantôme » : la photo du contrôle précédent s'affiche
// en transparence sur l'image de la caméra. On se place pour que les deux se superposent,
// ce qui rend la comparaison (à l'œil comme par l'IA) bien plus fiable.
export default function Camera({ ghost, title, tip, onShot, onClose }) {
  const video = useRef(null)
  const [err, setErr] = useState('')
  const [opacity, setOpacity] = useState(0.35)

  useEffect(() => {
    let stream
    let closed = false
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        stream = s
        if (closed) return stop() // fermé avant l'accord de la personne
        if (video.current) video.current.srcObject = s
      })
      .catch(() => setErr('Caméra indisponible. Utilisez « Choisir une photo ».'))
    if (!navigator.mediaDevices) setErr('Caméra indisponible. Utilisez « Choisir une photo ».')
    const stop = () => stream?.getTracks().forEach((t) => t.stop())
    return () => ((closed = true), stop())
  }, [])

  function shoot() {
    const v = video.current
    if (!v?.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    c.toBlob((b) => b && onShot(b), 'image/jpeg', 0.9)
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black text-white">
      <div className="flex items-center gap-3 p-3">
        <div className="flex-1">
          <b className="text-lg">{title}</b>
          <div className="text-sm text-neutral-300">{tip}</div>
        </div>
        <button className="btn" onClick={onClose}>Annuler</button>
      </div>
      <div className="relative min-h-0 flex-1">
        <video ref={video} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-contain" />
        {ghost && <img src={ghost} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-contain" style={{ opacity }} />}
        {err && <p className="absolute inset-x-4 top-4 rounded-lg bg-alert p-3 font-semibold">{err}</p>}
      </div>
      <div className="grid gap-3 p-4">
        {ghost && (
          <label className="flex items-center gap-3 text-sm">
            Photo précédente
            <input type="range" min="0" max="0.8" step="0.05" value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="flex-1 accent-taxi" />
          </label>
        )}
        <div className="flex items-center justify-center gap-4">
          <label className="btn cursor-pointer">
            Choisir une photo
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files[0] && onShot(e.target.files[0])} />
          </label>
          <button onClick={shoot} disabled={!!err} aria-label="Prendre la photo" className="h-18 w-18 rounded-full border-4 border-white bg-taxi disabled:opacity-30" />
        </div>
      </div>
    </div>
  )
}
