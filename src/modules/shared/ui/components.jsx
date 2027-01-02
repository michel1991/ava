import { Component, useEffect, useRef, useState } from 'react'
import Camera from '../../../components/Camera.jsx'
import { reportError } from '../../../lib/errorReporter.js'
import { shrink } from '../../../lib/image.js'

export const fcfa = (n) => `${Number(n).toLocaleString('fr-FR')} FCFA`
export const day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
export const digits = (s) => s.replace(/\D/g, '')

export const ErrorText = ({ children }) => (children ? <p role="alert" className="font-semibold text-alert">{children}</p> : null)
export const Loading = () => <p className="text-neutral-500">Chargement…</p>
export const Empty = ({ children }) => <p className="card text-neutral-600 dark:text-neutral-400">{children}</p>

export function Page({ title, back, action, children }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {back && <a href={back[0]} className="inline-flex min-h-11 items-center justify-self-start font-semibold">← {back[1]}</a>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">{title}</h1>
        {action}
      </div>
      {children}
    </div>
  )
}

/**
 * Shows `children(data)` once loaded. An error keeps the last data on screen.
 * @template D
 * @param {{ state: { data?: D, error?: string, reload: () => any }, children: (data: D) => any }} props
 */
export function Async({ state, children }) {
  return (
    <>
      <ErrorText>{state.error}</ErrorText>
      {state.error && <button className="btn justify-self-start" onClick={state.reload}>Réessayer</button>}
      {state.data !== undefined ? children(state.data) : !state.error && <Loading />}
    </>
  )
}

/** A crash in one screen is reported and leaves the rest of the app usable. */
export class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error, info) {
    reportError(error, { kind: 'react', component: info.componentStack?.slice(0, 1500) })
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="card grid gap-3">
        <h1 className="h1">Cet écran a rencontré un problème</h1>
        <p>L’erreur a été signalée à l’administrateur. Vos données enregistrées ne sont pas touchées.</p>
        <button className="btn btn-main justify-self-start" onClick={() => location.reload()}>Recharger</button>
      </div>
    )
  }
}

/** Takes or picks one photo. Gives a reduced JPEG blob to `onChange`. */
export function PhotoField({ label, tip, value, onChange }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const url = useObjectUrl(value)
  async function take(file) {
    setOpen(false)
    setBusy(true)
    setError('')
    try {
      onChange((await shrink(file)).blob)
    } catch {
      setError('Cette photo n’a pas pu être lue. Réessayez.')
    }
    setBusy(false)
  }
  return (
    <div className="grid content-start gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <button type="button" onClick={() => setOpen(true)} aria-label={value ? `Reprendre : ${label}` : label}
        className="grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-xl border-2 border-dashed border-neutral-400">
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="p-3 text-center font-semibold">{busy ? 'Un instant…' : 'Prendre la photo'}</span>}
      </button>
      {value && <span className="muted">Touchez la photo pour la reprendre.</span>}
      <ErrorText>{error}</ErrorText>
      {open && <Camera title={label} tip={tip} onClose={() => setOpen(false)} onShot={take} />}
    </div>
  )
}

export function useObjectUrl(blob) {
  const [url, setUrl] = useState()
  useEffect(() => {
    if (!blob) return setUrl(undefined)
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

/** Finger signature. Gives a PNG blob to `onChange`, or null when cleared. */
export function SignaturePad({ onChange }) {
  const canvas = useRef(null)
  const strokes = useRef([]) // points as fractions of the pad, so a rotation of the phone keeps the drawing
  const drawing = useRef(false)
  const [signed, setSigned] = useState(false)

  const paint = () => {
    const c = canvas.current
    if (!c) return
    const ratio = Math.min(2, Math.max(1, devicePixelRatio || 1)) // above 2, the file grows and the eye sees no gain
    const { width, height } = c.getBoundingClientRect()
    c.width = Math.round(width * ratio)
    c.height = Math.round(height * ratio)
    const g = c.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.strokeStyle = '#111'
    g.lineWidth = 2.5 * ratio
    g.lineCap = g.lineJoin = 'round'
    for (const s of strokes.current) {
      g.beginPath()
      s.forEach(([x, y], i) => (i ? g.lineTo(x * c.width, y * c.height) : g.moveTo(x * c.width, y * c.height)))
      g.stroke()
    }
  }
  useEffect(() => {
    paint()
    const observer = new ResizeObserver(paint)
    observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [])

  const point = (e) => {
    const b = canvas.current.getBoundingClientRect()
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]
  }
  const start = (e) => {
    e.preventDefault()
    canvas.current.setPointerCapture(e.pointerId)
    drawing.current = true
    strokes.current.push([point(e)])
  }
  const move = (e) => {
    if (!drawing.current) return
    strokes.current.at(-1).push(point(e))
    paint()
  }
  const end = () => {
    if (!drawing.current) return
    drawing.current = false
    const length = strokes.current.reduce((sum, s) => sum + s.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0), 0)
    if (length < 0.15) return // a stray touch is not a signature
    setSigned(true)
    canvas.current.toBlob((blob) => onChange(blob), 'image/png')
  }
  const clear = () => {
    strokes.current = []
    setSigned(false)
    onChange(null)
    paint()
  }
  return (
    <div className="grid gap-2">
      <canvas ref={canvas} aria-label="Zone de signature" role="img"
        className="h-44 w-full touch-none rounded-xl border-2 border-neutral-400 bg-white sm:h-56"
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
      <div className="flex items-center justify-between gap-3">
        <span className="muted">{signed ? 'Signature enregistrée.' : 'Signez avec le doigt dans le cadre.'}</span>
        <button type="button" className="btn" onClick={clear}>Effacer</button>
      </div>
    </div>
  )
}
