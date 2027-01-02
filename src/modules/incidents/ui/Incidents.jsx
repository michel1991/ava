import { useState } from 'react'
import { Lightbox } from '../../../components/ui.jsx'
import { fmtDate } from '../../../lib/image.js'
import { store } from '../../../lib/store.js'
import { uuid } from '../../../lib/uuid.js'
import { backend } from '../../backend/index.js'
import { useCan, useSession } from '../../access/ui/session.jsx'
import { maySettle } from '../../tasks/domain/tasks.js'
import { useTasks } from '../../tasks/ui/TasksProvider.jsx'
import { Async, digits, Empty, ErrorText, fcfa, Page, PhotoField } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import CheckDialog, { CheckLine } from '../../shared/ui/CheckDialog.jsx'
import NotifyBanner from '../../shared/ui/NotifyBanner.jsx'
import { INCIDENT_KINDS } from '../../shared/ui/messages.js'

/** @typedef {import('../../shared/database.js').Row<'incidents'>} Incident */
/** @typedef {import('../../shared/database.js').Row<'incidentEvents'>} IncidentEvent */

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
              {shown.map((i) => <li key={i.id} className="grid"><IncidentCard incident={i} urls={urls} link /></li>)}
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
  const can = useCan()
  const tasks = useTasks()
  const state = useLoad(async () => {
    const incident = await backend.incidents.get(id)
    if (!incident) return null
    const events = await backend.incidents.events(id)
    const urls = await backend.incidents.photoUrls([...incident.photos, ...events.map((e) => e.photo)])
    return { incident, urls, events }
  }, [id])
  const onDone = () => (tasks.reload(), state.reload())
  return (
    <Page title="Incident" back={['#/incidents', 'Incidents']}>
      <Async state={state}>
        {(data) => {
          if (!data) return <Empty>Incident introuvable, ou réservé à d’autres personnes.</Empty>
          const { incident, urls, events } = data
          const open = incident.status === 'OPEN'
          const notice = noticeOf(incident, events.at(-1), me.id)
          return (
            <>
              {notice && <NotifyBanner key={events.length} subject={notice.subject} text={notice.text} path={`#/incidents/${id}`} saved={notice.saved} />}
              <IncidentCard incident={incident} urls={urls} />
              {events.length > 0 && <History incident={incident} events={events} urls={urls} onDone={onDone} />}
              {can('incident.handle') && <FollowUp incident={incident} onDone={onDone} />}
            </>
          )
        }}
      </Async>
    </Page>
  )
}

/**
 * What the person who acted last can tell the others, or null. Never what a note says, nor an amount: the message leaves the app.
 * @param {Incident} incident @param {IncidentEvent|undefined} last @param {string} myId
 */
function noticeOf(incident, last, myId) {
  // Resolved since then: nothing left to announce.
  if (incident.status === 'RESOLVED' && !(last && new Date(last.createdAt) > new Date(incident.resolvedAt))) return null
  if ((last ? last.authorId : incident.reporterId) !== myId) return null
  const about = `(${INCIDENT_KINDS[incident.kind]})${incident.plate ? ` sur le véhicule ${incident.plate}` : ''}`
  if (!last) return { subject: 'Incident à traiter', text: `Incident déclaré ${about}.`, saved: 'Votre incident est enregistré.' }
  if (last.kind === 'TAKEN') return { subject: 'Incident pris en charge', text: `Je m’occupe de l’incident ${about}.`, saved: 'Vous vous occupez de cet incident.' }
  return { subject: 'Nouvelle note sur un incident', text: `Nouvelle note sur l’incident ${about}.`, saved: 'Votre note est enregistrée.' }
}

const badge = (i) => (i.status === 'RESOLVED' ? ['Résolu', 'bg-green-700 text-white'] : i.handlerId ? ['En cours', 'bg-taxi text-neutral-900'] : ['À traiter', 'bg-alert text-white'])

/** `link`: in the list, the card opens the incident. @param {{ incident: Incident, urls: Record<string, string>, link?: boolean }} props */
function IncidentCard({ incident: i, urls, link }) {
  const [zoom, setZoom] = useState(null)
  return (
    <article className="card grid content-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`badge ${badge(i)[1]}`}>{badge(i)[0]}</span>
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
      {i.status === 'OPEN' && i.handlerId && <p><b>{i.handlerName}</b> s’en occupe <span className="muted">· depuis le {fmtDate(i.handledAt)}</span></p>}
      {link && <a href={`#/incidents/${i.id}`} className="btn justify-self-start">Ouvrir<span className="sr-only"> l’incident {INCIDENT_KINDS[i.kind]} {i.plate}</span></a>}
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </article>
  )
}

/** @param {{ incident: Incident, events: IncidentEvent[], urls: Record<string, string>, onDone: () => any }} props */
function History({ incident, events, urls, onDone }) {
  const me = useSession()
  const [zoom, setZoom] = useState(null)
  const amounts = events.filter((e) => e.amount)
  const total = (list) => fcfa(list.reduce((sum, e) => sum + e.amount, 0))
  const toRefund = amounts.filter((e) => e.toRefund && !e.settledAt)
  return (
    <section className="card grid gap-3">
      <h2 className="text-xl font-bold">Suivi</h2>
      <ol className="grid gap-3">
        {events.map((e) => (
          <li key={e.id} className="border-l-4 border-neutral-300 pl-3 dark:border-neutral-700">
            {e.amount && <b className="block">Montant : {fcfa(e.amount)}{e.toRefund && !e.settledAt && ' · à rembourser'}</b>}
            <p className="whitespace-pre-line break-words">{e.kind === 'TAKEN' ? 'S’en occupe' : e.body}</p>
            {urls[e.photo] && (
              <button className="my-2 block" onClick={() => setZoom(urls[e.photo])} aria-label="Agrandir la photo de la note">
                <img src={urls[e.photo]} alt="" className="h-28 w-28 rounded-lg object-cover" />
              </button>
            )}
            <span className="muted">{e.authorName} · {fmtDate(e.createdAt)}</span>
            {e.settledAt && <p className="mt-2 break-words"><b>Réglé</b>{e.settledComment && ` : ${e.settledComment}`} <span className="muted block">{e.settledByName} · {fmtDate(e.settledAt)}</span></p>}
            {maySettle(me, e) && <Settle incident={incident} expense={e} onDone={onDone} />}
          </li>
        ))}
      </ol>
      {amounts.length > 1 && <p className="font-semibold">Total noté : {total(amounts)}{toRefund.length > 0 && `, dont ${total(toRefund)} à rembourser`}</p>}
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </section>
  )
}

/** The money was given back, or the comment says why not. Final: checked once more first. @param {{ incident: Incident, expense: IncidentEvent, onDone: () => any }} props */
function Settle({ incident, expense, onDone }) {
  const [text, setText] = useState('')
  const [checking, setChecking] = useState(false)
  const { busy, error, run } = useAction()
  const save = () => run(async () => {
    try {
      await backend.incidents.settle(expense.id, text.trim())
    } catch (e) {
      if (e.code !== 'ALREADY_SETTLED') throw e // otherwise the reloaded screen shows who settled it
    }
    setChecking(false)
    await onDone()
  })
  return (
    <form className="mt-3 grid gap-3" onSubmit={(e) => (e.preventDefault(), setChecking(true))}>
      <label className="label">Commentaire, ou motif d’un refus (facultatif)
        <input className="field" maxLength={1000} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder="Payé en espèces" />
      </label>
      <ErrorText>{!checking && error}</ErrorText>
      <button className="btn btn-main justify-self-start">C’est réglé</button>
      {checking && (
        <CheckDialog title="Vérifiez avant de régler" yes="Oui, c’est réglé" busy={busy} error={error} onEdit={() => setChecking(false)} onConfirm={save}>
          <dl className="grid gap-2">
            <CheckLine label="Montant">{fcfa(expense.amount)}</CheckLine>
            <CheckLine label="Pour">{expense.authorName}</CheckLine>
            <CheckLine label="Incident">{[INCIDENT_KINDS[incident.kind], incident.plate].filter(Boolean).join(' · ')}</CheckLine>
          </dl>
          <p className="max-h-40 overflow-y-auto break-words"><b>Commentaire :</b> {text.trim() || 'aucun'}</p>
        </CheckDialog>
      )}
    </form>
  )
}

/** @param {{ incident: Incident, onDone: () => any }} props */
function FollowUp({ incident, onDone }) {
  const me = useSession()
  const { busy, error, run } = useAction()
  const open = incident.status === 'OPEN' // once resolved, only notes: a refund can come later
  const take = () => run(() => backend.incidents.take(incident).finally(onDone)) // refused: the screen shows who has it
  return (
    <section className="card grid gap-4">
      <h2 className="text-xl font-bold">{open ? 'Faire avancer' : 'Ajouter une note'}</h2>
      {open && incident.handlerId !== me.id && (
        <button className="btn btn-main justify-self-start" disabled={busy} onClick={take}>{busy ? 'Envoi en cours…' : incident.handlerId ? 'Prendre le relais' : 'Je m’en occupe'}</button>
      )}
      <ErrorText>{error}</ErrorText>
      <NoteForm incident={incident} onDone={onDone} />
    </section>
  )
}

const Check = ({ checked, onChange, children }) => (
  <label className="flex min-h-11 items-center gap-3">
    <input type="checkbox" className="h-6 w-6 shrink-0 accent-neutral-900 dark:accent-taxi" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    {children}
  </label>
)

/**
 * One form for a note and for the resolution: a driver who pays a small repair does everything at once.
 * @param {{ incident: Incident, onDone: () => any }} props
 */
function NoteForm({ incident, onDone }) {
  const [resolving, setResolving] = useState(false)
  const [id, setId] = useState(uuid) // kept until the note is saved: sent again after a network cut, it is not recorded twice
  const [text, setText] = useState('')
  const [withAmount, setWithAmount] = useState(false)
  const [toRefund, setToRefund] = useState(false)
  const [amount, setAmount] = useState('')
  const [photo, setPhoto] = useState(null)
  const [checking, setChecking] = useState(false)
  const { busy, error, run, setError } = useAction()
  const save = () =>
    run(async () => {
      const body = text.trim()
      // The note first: if the network cuts in between, sending again finds it and goes on.
      if (!resolving || withAmount || photo) {
        await backend.incidents.addNote({ id, incidentId: incident.id, body, amount: withAmount ? Number(amount) : null, toRefund: withAmount && toRefund }, photo)
      }
      if (resolving) await backend.incidents.resolve(incident.id, body)
      setResolving(false)
      setId(uuid())
      setText('')
      setWithAmount(false)
      setToRefund(false)
      setAmount('')
      setPhoto(null)
      setChecking(false)
      await onDone()
    })
  const submit = (e) => {
    e.preventDefault()
    if (!withAmount) return save()
    setError('')
    setChecking(true) // a note cannot be changed afterwards: money is always checked first
  }
  return (
    <form className="grid gap-3" onSubmit={submit}>
      <label className="label">{resolving ? 'Ce qui a été fait' : 'Note de suivi'}
        <textarea className="field py-2" rows={2} maxLength={2000} required value={text} onChange={(e) => setText(e.target.value)} placeholder={resolving ? 'Huile remplacée, pneu changé…' : 'Garage appelé, pièce commandée…'} />
      </label>
      <Check checked={withAmount} onChange={setWithAmount}>Ajouter un montant</Check>
      {withAmount && (
        <>
          <label className="label">Montant (FCFA)
            <input className="field" inputMode="numeric" autoComplete="off" required value={amount && Number(amount).toLocaleString('fr-FR')} onChange={(e) => setAmount(digits(e.target.value).slice(0, 9))} />
          </label>
          <Check checked={toRefund} onChange={setToRefund}>À me rembourser</Check>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <PhotoField label="Photo (facultatif)" tip="Montrez le reçu ou la réparation." value={photo} onChange={setPhoto} />
      </div>
      <ErrorText>{!checking && error}</ErrorText>
      <div className="flex flex-wrap gap-3">
        <button className={`btn ${resolving ? 'btn-main' : ''}`} disabled={busy || !text.trim() || (withAmount && !Number(amount))}>{busy ? 'Envoi en cours…' : resolving ? 'Confirmer : résolu' : 'Ajouter la note'}</button>
        {incident.status === 'OPEN' && <button type="button" className="btn" disabled={busy} onClick={() => setResolving(!resolving)}>{resolving ? 'Annuler' : 'Marquer comme résolu'}</button>}
      </div>
      {checking && (
        <CheckDialog title={resolving ? 'Vérifiez avant de résoudre' : 'Vérifiez avant d’enregistrer'} yes="Oui, enregistrer" busy={busy} error={error} onEdit={() => setChecking(false)} onConfirm={save}>
          <dl className="grid gap-2">
            <CheckLine label="Montant">{fcfa(amount)}</CheckLine>
            <CheckLine label="À me rembourser">{toRefund ? 'Oui' : 'Non'}</CheckLine>
            <CheckLine label="Photo">{photo ? 'Jointe' : 'Aucune'}</CheckLine>
          </dl>
          <p className="max-h-40 overflow-y-auto whitespace-pre-line break-words">{text.trim()}</p>
        </CheckDialog>
      )}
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
