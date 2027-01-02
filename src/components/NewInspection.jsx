import { useCallback, useEffect, useState } from 'react'
import { store } from '../lib/store.js'
import { reportError } from '../lib/errorReporter.js'
import { shrink } from '../lib/image.js'
import { uuid } from '../lib/uuid.js'
import { messageFor } from '../modules/shared/ui/messages.js'
import { detect, loadModel, markNew, modelStatus } from '../lib/detect.js'
import { nextZone, ZONES } from '../lib/zones.js'
import { PhotoBoxes } from './ui.jsx'
import Camera from './Camera.jsx'
import { OUTLINES } from './carDrawings.jsx'
import { DetectionBanner, UncheckedPhotos } from './DamageDetection.jsx'
import InspectionHelp from './InspectionHelp.jsx'

export default function NewInspection({ vehicleId, user }) {
  const [vehicle, setVehicle] = useState(/** @type {import('../modules/shared/database.js').Row<'vehicles'>|false} */ (null))
  const [prev, setPrev] = useState(/** @type {import('../modules/shared/database.js').Row<'inspections'>[]} */ ([])) // contrôles précédents, du plus récent au plus ancien
  const [ghosts, setGhosts] = useState({}) // zone -> URL de la photo précédente
  const [ai, setAi] = useState(/** @type {import('./DamageDetection.jsx').Ai} */ ({ state: 'checking' }))
  const [shots, setShots] = useState({}) // zone -> { blob, url, detections, busy }
  const [cam, setCam] = useState(null) // zone en cours de prise de vue
  const [guided, setGuided] = useState(false) // vrai : les vues s'enchaînent ; faux : une seule photo
  const [form, setForm] = useState({ km: '', driver: '', note: '' })
  const [id] = useState(uuid) // gardé d'un essai à l'autre : une coupure du réseau ne crée pas de doublon
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [analysing, setAnalysing] = useState(false) // photos prises avant l'arrivée de l'IA
  const [asking, setAsking] = useState(false) // des photos n'ont pas été vérifiées : question ouverte

  const [notLoaded, setNotLoaded] = useState(false)

  const startAi = useCallback(() => {
    setAi((a) => ({ ...a, state: 'loading' }))
    loadModel((percent) => setAi((a) => ({ ...a, percent }))).then(
      () => setAi({ state: 'ready' }),
      (e) => (reportError(e), setAi((a) => ({ ...a, state: 'failed' })))
    )
  }, [])
  const checkAi = useCallback(() => {
    setAi({ state: 'checking' })
    modelStatus().then((s) => (s.state === 'ready' ? startAi() : setAi(s)), () => setAi({ state: 'failed' }))
  }, [startAi])

  useEffect(() => {
    checkAi()
    Promise.all([store.listVehicles(), store.listInspections(vehicleId)]).then(async ([vs, ins]) => {
      setVehicle(vs.find((v) => v.id === vehicleId) || false)
      setPrev(ins)
      const paths = Object.fromEntries(ZONES.map((z) => [z.key, ins.find((i) => i.photos?.[z.key])?.photos[z.key]]))
      const urls = await store.photoUrls(Object.values(paths))
      setGhosts(Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, urls[p]])))
    }).catch((e) => (reportError(e), setNotLoaded(true)))
  }, [vehicleId, checkAi])

  // Une entrée d'historique pendant que la caméra est ouverte : le bouton Retour du téléphone ferme la caméra,
  // au lieu de quitter le contrôle et de perdre les photos.
  const camOpen = cam !== null
  useEffect(() => {
    if (!camOpen) return
    const onBack = () => setCam(null)
    addEventListener('popstate', onBack)
    return () => removeEventListener('popstate', onBack)
  }, [camOpen])
  function openCam(key, all = false) {
    history.pushState({ camera: true }, '')
    setErr('')
    setGuided(all)
    setCam(key)
  }
  const closeCam = () => (setCam(null), history.back())
  // Photo gardée ou vue passée : la vue suivante, ou la fin.
  function goOn() {
    const next = guided ? nextZone(shots, cam) : null
    if (next) setCam(next)
    else closeCam()
  }

  // Dégâts relevés au dernier contrôle où cette zone a été analysée (null = pas de référence).
  const previousFor = (key) => {
    const i = prev.find((x) => x.photos?.[key])
    return Array.isArray(i?.detections?.[key]) ? i.detections[key] : null
  }

  // Sans analyse, la photo reste utile : on la garde.
  async function analyse(key, bitmap) {
    const found = await detect(bitmap).catch((e) => reportError(e))
    return found ? markNew(found, previousFor(key)) : null
  }

  const unchecked = ZONES.filter((z) => z.ai && shots[z.key]?.blob && !shots[z.key].detections)

  // L'IA vient d'arriver : analyser les photos prises en attendant.
  useEffect(() => {
    if (ai.state !== 'ready') return
    setAnalysing(true)
    Promise.all(unchecked.map(({ key }) => {
      const { blob } = shots[key]
      return createImageBitmap(blob).then((bitmap) => analyse(key, bitmap)).then((detections) =>
        // Une photo reprise entre-temps a déjà sa propre analyse.
        setShots((s) => (s[key]?.blob === blob ? { ...s, [key]: { ...s[key], detections } } : s)))
    })).catch((e) => reportError(e)).finally(() => setAnalysing(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai.state])

  async function onShot(zone, file) {
    goOn()
    setShots((s) => ({ ...s, [zone.key]: { busy: true } }))
    try {
      const { blob, bitmap } = await shrink(file)
      const detections = zone.ai && ai.state === 'ready' ? await analyse(zone.key, bitmap) : null
      setShots((s) => ({ ...s, [zone.key]: { blob, url: URL.createObjectURL(blob), detections } }))
    } catch {
      setShots(({ [zone.key]: _, ...s }) => s)
      setErr(`La photo « ${zone.label} » n’a pas pu être lue. Reprenez-la.`)
    }
  }

  const ready = Object.values(shots).filter((s) => s.blob)
  const busy = Object.values(shots).some((s) => s.busy)
  const newCount = Object.values(shots).reduce((n, s) => n + (s.detections?.filter((d) => d.isNew).length || 0), 0)

  async function save() {
    setSaving(true)
    setErr('')
    try {
      const blobs = Object.fromEntries(Object.entries(shots).filter(([, s]) => s.blob).map(([k, s]) => [k, s.blob]))
      const detections = Object.fromEntries(Object.entries(shots).filter(([, s]) => s.detections).map(([k, s]) => [k, s.detections]))
      const row = await store.createInspection(
        {
          id,
          vehicleId,
          author: user.email,
          km: form.km ? Number(form.km) : null,
          driver: form.driver.trim() || null,
          note: form.note.trim() || null,
          detections,
          newCount,
        },
        blobs
      )
      location.hash = `#/i/${row.id}`
    } catch (e) {
      reportError(e)
      setErr(e.code === 'ALREADY_RECORDED' ? messageFor(e) : 'Enregistrement impossible. Vérifiez la connexion et réessayez : vos photos sont conservées.')
      setSaving(false)
    }
  }

  if (notLoaded) return <p role="alert" className="font-semibold text-alert">Chargement impossible. Vérifiez la connexion, puis rouvrez cette page.</p>
  if (vehicle === null) return <p className="text-neutral-500">Chargement…</p>
  if (vehicle === false) return <p>Véhicule introuvable. <a className="underline" href="#/">Retour</a></p>
  const z = ZONES.find((x) => x.key === cam)
  // Taille encore inconnue : la redemander, pour ne jamais télécharger sans l'avoir annoncée.
  const activate = ai.megabytes ? startAi : checkAi

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href={`#/v/${vehicleId}`} className="font-semibold">← {vehicle.plate}</a>
        <InspectionHelp />
      </div>
      <div>
        <h1 className="text-4xl font-bold leading-none" style={{ fontFamily: 'Barlow Condensed' }}>Nouveau contrôle</h1>
        <p className="mt-2 text-neutral-600 dark:text-neutral-400">
          L’appli vous guide d’une vue à l’autre. Pour une seule photo, touchez sa case. {prev.length ? 'La photo précédente apparaît en transparence : alignez-vous dessus.' : 'Ce premier contrôle servira de référence.'}
        </p>
      </div>
      <DetectionBanner ai={ai} onStart={activate} />

      {nextZone(shots) && (
        <button className="btn btn-main min-h-14 text-lg" onClick={() => openCam(nextZone(shots), true)}>
          {Object.keys(shots).length ? 'Continuer les photos' : 'Commencer les photos'}
        </button>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ZONES.map((zone) => {
          const s = shots[zone.key]
          const n = s?.detections?.filter((d) => d.isNew).length
          return (
            <div key={zone.key} className="grid gap-1">
              {s?.url ? (
                <PhotoBoxes src={s.url} detections={s.detections} alt={zone.label} onOpen={() => openCam(zone.key)} />
              ) : (
                <button onClick={() => openCam(zone.key)} disabled={s?.busy} aria-label={`Photographier : ${zone.label}`} className="grid aspect-[4/3] place-items-center rounded-xl border-2 border-dashed border-neutral-400 text-4xl text-neutral-400">
                  {s?.busy ? '…' : '+'}
                </button>
              )}
              <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                {zone.label}
                {s?.busy && <span className="text-neutral-500">analyse…</span>}
                {n > 0 && <span className="badge bg-alert text-white">{n} nouveau{n > 1 ? 'x' : ''}</span>}
                {s?.detections && !n && <span className="text-neutral-500">RAS</span>}
              </div>
            </div>
          )
        })}
      </div>

      <div className="card grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">
          Kilométrage
          <input className="field" inputMode="numeric" value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value.replace(/\D/g, '') })} placeholder="85400" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Chauffeur / locataire
          <input className="field" value={form.driver} onChange={(e) => setForm({ ...form, driver: e.target.value })} />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
          Remarques
          <textarea className="field py-2" rows="2" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </label>
        {asking && !unchecked.length && !saving && (
          <p role="status" className="font-semibold sm:col-span-2">
            Photos vérifiées : {newCount ? `${newCount} nouveau${newCount > 1 ? 'x' : ''} dégât${newCount > 1 ? 's' : ''}` : 'aucun nouveau dégât trouvé'}. Regardez-les, puis enregistrez.
          </p>
        )}
        {err && <p className="font-semibold text-alert sm:col-span-2">{err}</p>}
        <button className="btn btn-main text-lg sm:col-span-2" disabled={!ready.length || busy || saving} onClick={() => (unchecked.length ? (setErr(''), setAsking(true)) : save())}>
          {saving ? 'Envoi des photos…' : `Enregistrer le contrôle (${ready.length}/${ZONES.length} photos)`}
        </button>
      </div>

      {asking && (unchecked.length > 0 || saving) && (
        <UncheckedPhotos ai={ai} zones={unchecked.map((u) => u.label)} analysing={analysing} onStart={activate}
          busy={saving} error={err} onEdit={() => setAsking(false)} onConfirm={save} />
      )}
      {z && (
        <Camera title={guided ? `${ZONES.indexOf(z) + 1}/${ZONES.length} · ${z.label}` : z.label} tip={z.tip} ghost={ghosts[z.key]} outline={OUTLINES[z.key]}
          review nightOk={z.nightOk} closeLabel={guided ? 'Terminer' : 'Annuler'} onSkip={guided ? goOn : undefined} onClose={closeCam} onShot={(f) => onShot(z, f)} />
      )}
    </div>
  )
}
