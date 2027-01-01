import { useState } from 'react'
import { Lightbox } from '../../../components/ui.jsx'
import { fmtDate } from '../../../lib/image.js'
import { store } from '../../../lib/store.js'
import { uuid } from '../../../lib/uuid.js'
import { backend } from '../../backend/index.js'
import { useCan, useSession } from '../../access/ui/session.jsx'
import { useTasks } from '../../tasks/ui/TasksProvider.jsx'
import { Async, Empty, ErrorText, Page, PhotoField } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import NotifyBanner from '../../shared/ui/NotifyBanner.jsx'
import { INCIDENT_KINDS } from '../../shared/ui/messages.js'

export default function Incidents({ route }) {
  return route === 'new' ? <NewIncident /> : route ? <OneIncident key={route} id={route} /> : <IncidentList />
}

function IncidentList() {
  const can = useCan()
  const [onlyOpen, setOnlyOpen] = useState(true)
  const state = useLoad(async () => {
    const rows = await backend.incidents.list()
    return { rows, urls: await backend.incidents.photoUrls(rows.flatMap((i) => i.photos)) }
  }, [])
  return (
    <Page title="Incidents" action={can('incident.report') && <a href="#/incidents/new" className="btn btn-main w-full sm:w-auto">Déclarer un incident</a>}>
      <div className="chips" role="group" aria-label="Filtrer">
        <button className="chip" aria-pressed={onlyOpen} onClick={() => setOnlyOpen(true)}>À traiter</button>
        <button className="chip" aria-pressed={!onlyOpen} onClick={() => setOnlyOpen(false)}>Tous</button>
      </div>
      <Async state={state}>
        {({ rows, urls }) => {
          const shown = rows.filter((i) => !onlyOpen || i.status === 'OPEN')
          if (!shown.length) return <Empty>{onlyOpen ? 'Aucun incident à traiter.' : 'Aucun incident déclaré.'}</Empty>
          return (
            <ul className="grid gap-3 md:grid-cols-2">
              {shown.map((i) => <li key={i.id} className="grid"><IncidentCard incident={i} urls={urls} onDone={state.reload} /></li>)}
            </ul>
          )
        }}
      </Async>
    </Page>
  )
}

/** The address used by the "À faire" page and by the "Prévenir" message. Shows one incident, resolved or not. */
function OneIncident({ id }) {
  const me = useSession()
  const state = useLoad(async () => {
    const incident = await backend.incidents.get(id)
    return { incident, urls: incident ? await backend.incidents.photoUrls(incident.photos) : {} }
  }, [id])
  return (
    <Page title="Incident" back={['#/incidents', 'Incidents']}>
      <Async state={state}>
        {({ incident, urls }) => !incident ? <Empty>Incident introuvable, ou réservé à d’autres personnes.</Empty> : (
          <>
            {incident.status === 'OPEN' && incident.reporterId === me.id && (
              <NotifyBanner
                subject="Incident à traiter"
                text={`Incident déclaré (${INCIDENT_KINDS[incident.kind]})${incident.plate ? ` sur le véhicule ${incident.plate}` : ''}.`}
                path={`#/incidents/${id}`}
                saved="Votre incident est enregistré."
              />
            )}
            <IncidentCard incident={incident} urls={urls} onDone={state.reload} />
          </>
        )}
      </Async>
    </Page>
  )
}

/** @param {{ incident: import('../../shared/database.js').Row<'incidents'>, urls: Record<string, string>, onDone: () => any }} props */
function IncidentCard({ incident: i, urls, onDone }) {
  const can = useCan()
  const [zoom, setZoom] = useState(null)
  return (
    <article className="card grid content-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`badge ${i.status === 'OPEN' ? 'bg-alert text-white' : 'bg-green-700 text-white'}`}>{i.status === 'OPEN' ? 'À traiter' : 'Résolu'}</span>
        <b>{INCIDENT_KINDS[i.kind]}</b>
        {i.plate && <span className="plate">{i.plate}</span>}
      </div>
      <span className="muted">{i.reporterName} · {fmtDate(i.createdAt)}</span>
      <p className="whitespace-pre-line break-words">{i.description}</p>
      {i.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {i.photos.filter((p) => urls[p]).map((p, n) => (
            <button key={p} onClick={() => setZoom(urls[p])} aria-label={`Agrandir la photo ${n + 1}`}>
              <img src={urls[p]} alt="" className="aspect-square w-full rounded-lg object-cover" />
            </button>
          ))}
        </div>
      )}
      {i.status === 'RESOLVED' && <p className="border-l-4 border-green-700 pl-3 break-words">{i.resolution} <span className="muted block">{i.resolvedByName} · {fmtDate(i.resolvedAt)}</span></p>}
      {i.status === 'OPEN' && can('incident.handle') && <Resolve incident={i} onDone={onDone} />}
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </article>
  )
}

/** @param {{ incident: import('../../shared/database.js').Row<'incidents'>, onDone: () => any }} props */
function Resolve({ incident, onDone }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const { busy, error, run } = useAction()
  const tasks = useTasks()
  if (!open) return <button className="btn justify-self-start" onClick={() => setOpen(true)}>Marquer comme résolu</button>
  return (
    <form className="grid gap-3" onSubmit={(e) => (e.preventDefault(), run(async () => (await backend.incidents.resolve(incident.id, text.trim()), tasks.reload(), await onDone())))}>
      <label className="label">Ce qui a été fait
        <textarea className="field py-2" rows="2" maxLength={2000} required value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <ErrorText>{error}</ErrorText>
      <button className="btn btn-main justify-self-start" disabled={busy || !text.trim()}>Enregistrer</button>
    </form>
  )
}

function NewIncident() {
  const can = useCan()
  const [id] = useState(uuid)
  const [form, setForm] = useState({ kind: 'BREAKDOWN', vehicleId: '', description: '' })
  const [photos, setPhotos] = useState([])
  const vehicles = useLoad(async () => (can('vehicle.read') ? store.listVehicles() : null), [])
  const { busy, error, run } = useAction()
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      await backend.incidents.report({ id, kind: form.kind, vehicleId: form.vehicleId || null, description: form.description.trim() }, photos)
      location.hash = `#/incidents/${id}`
    })
  }
  return (
    <Page title="Déclarer un incident" back={['#/incidents', 'Incidents']}>
      <form className="card grid gap-4 md:grid-cols-2" onSubmit={submit}>
        <fieldset className="grid gap-2 md:col-span-2">
          <legend className="mb-1 text-sm font-semibold">Que s’est-il passé ?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(INCIDENT_KINDS).map(([k, l]) => <button type="button" key={k} className="chip justify-center" aria-pressed={form.kind === k} onClick={() => set({ kind: k })}>{l}</button>)}
          </div>
        </fieldset>
        <div className="grid content-start gap-4">
          {vehicles.data?.length > 0 && (
            <label className="label">Véhicule
              <select className="field" value={form.vehicleId} onChange={(e) => set({ vehicleId: e.target.value })}>
                <option value="">Non précisé</option>
                {vehicles.data.map((v) => <option key={v.id} value={v.id}>{v.plate}{v.model ? ` · ${v.model}` : ''}</option>)}
              </select>
            </label>
          )}
          <label className="label">Description
            <textarea className="field py-2" rows="5" required maxLength={2000} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Où, quand, ce qui s’est passé" />
          </label>
        </div>
        <div className="grid grid-cols-2 content-start gap-3">
          {[...photos, null].slice(0, 4).map((p, i) => (
            <PhotoField key={i} label={`Photo ${i + 1}`} tip="Montrez ce qui s’est passé." value={p} onChange={(blob) => setPhotos((all) => Object.assign([...all], { [i]: blob }))} />
          ))}
        </div>
        <ErrorText>{error}</ErrorText>
        <button className="btn btn-main text-lg md:col-span-2" disabled={busy || !form.description.trim()}>{busy ? 'Envoi en cours…' : 'Envoyer'}</button>
      </form>
    </Page>
  )
}
