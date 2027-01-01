import { useState } from 'react'
import { Lightbox } from '../../../components/ui.jsx'
import { fmtDate } from '../../../lib/image.js'
import { backend } from '../../backend/index.js'
import { useCan, useSession } from '../../access/ui/session.jsx'
import { Async, day, digits, Empty, ErrorText, fcfa, Page, PhotoField } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import { messageFor } from '../../shared/ui/messages.js'
import NotifyBanner from '../../shared/ui/NotifyBanner.jsx'
import { useTasks } from '../../tasks/ui/TasksProvider.jsx'
import { CONSENT, mayCancel, STATUS } from '../domain/remittance.js'
import ReceiveCheck from './ReceiveCheck.jsx'
import { STATUS_LABELS, StatusPill } from './StatusPill.jsx'

export default function RemittanceDetail({ id }) {
  const can = useCan()
  const me = useSession()
  const tasks = useTasks()
  const [zoom, setZoom] = useState(null)
  const state = useLoad(async () => {
    const r = await backend.remittances.get(id)
    if (!r) return null
    const [urls, events] = await Promise.all([
      backend.remittances.fileUrls([r.handoverPhoto, r.signature, r.receiptPhoto]),
      can('event.read') ? backend.remittances.events(id) : null,
    ])
    return { r, urls, events }
  }, [id])
  const onDone = () => (tasks.reload(), state.reload())
  return (
    <Page title="Recette" back={['#/remittances', 'Recettes']}>
      <Async state={state}>
        {(data) => {
          if (!data) return <Empty>Recette introuvable, ou réservée à d’autres personnes.</Empty>
          const { r, urls, events } = data
          return (
            <>
              {r.status === STATUS.SENT && r.supervisorId === me.id && (
                <NotifyBanner
                  subject="Recette à réceptionner"
                  text={`Recette du ${day(r.businessDate)} à réceptionner.`} // never the amount: the message leaves the app
                  path={`#/remittances/${id}`}
                  saved="Votre recette est enregistrée."
                />
              )}
              <section className="card grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <div className="grid gap-1">
                  <b className="text-xl">{r.driverName}</b>
                  <span>{day(r.businessDate)}</span>
                  <StatusPill remittance={r} />
                </div>
                <span className="figure text-5xl">{fcfa(r.receivedAmount ?? r.declaredAmount)}</span>
              </section>
              <div className="grid gap-4 md:grid-cols-2">
                <Side title="Remise au superviseur" who={r.supervisorName} at={r.signedAt} amount={r.declaredAmount} photo={urls[r.handoverPhoto]} onZoom={setZoom}>
                  <figure className="grid gap-1">
                    {urls[r.signature] && <img src={urls[r.signature]} alt={`Signature de ${r.driverName}`} className="max-h-36 w-full rounded-xl bg-white object-contain" />}
                    <figcaption className="muted">« {CONSENT} », signé par {r.driverName}</figcaption>
                  </figure>
                </Side>
                {r.receivedAt && (
                  <Side title="Réception par le trésorier" who={r.treasurerName} at={r.receivedAt} amount={r.receivedAmount} photo={urls[r.receiptPhoto]} onZoom={setZoom}>
                    {r.comment && <p className="whitespace-pre-line break-words">{r.comment}</p>}
                  </Side>
                )}
                {r.status === STATUS.CANCELLED && (
                  <section className="card grid content-start gap-2">
                    <h2 className="text-xl font-bold">Annulée</h2>
                    <span className="muted">{r.cancelledByName} · {fmtDate(r.cancelledAt)}</span>
                    <p className="whitespace-pre-line break-words">{r.cancelReason}</p>
                  </section>
                )}
                {r.status === STATUS.SENT && can('remittance.receive') && me.id !== r.supervisorId && <Receive remittance={r} onDone={onDone} />}
                {mayCancel(r, me) === 'YES' && <Cancel remittance={r} onDone={onDone} />}
                {mayCancel(r, me) === 'SOMEONE_ELSE' && <p className="muted">{messageFor({ code: 'HANDLER_CANNOT_CANCEL' })}</p>}
              </div>
              {events?.length > 0 && (
                <section className="card grid gap-2">
                  <h2 className="text-xl font-bold">Journal</h2>
                  <ol className="grid gap-1">
                    {events.map((e) => <li key={e.toStatus}><b>{STATUS_LABELS[e.toStatus]}</b> par {e.actorName} <span className="muted">· {fmtDate(e.occurredAt)}</span></li>)}
                  </ol>
                </section>
              )}
            </>
          )
        }}
      </Async>
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
    </Page>
  )
}

function Side({ title, who, at, amount, photo, onZoom, children }) {
  return (
    <section className="card grid content-start gap-3">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <span className="muted">{who} · {fmtDate(at)}</span>
      </div>
      <b className="figure text-3xl">{fcfa(amount)}</b>
      {photo && (
        <button onClick={() => onZoom(photo)} aria-label="Agrandir la photo de l’argent">
          <img src={photo} alt="Argent photographié" className="max-h-80 w-full rounded-xl object-cover" />
        </button>
      )}
      {children}
    </section>
  )
}

/** @param {{ remittance: import('../../shared/database.js').Row<'remittances'>, onDone: () => any }} props */
function Receive({ remittance: r, onDone }) {
  const [amount, setAmount] = useState('')
  const [comment, setComment] = useState('')
  const [photo, setPhoto] = useState(null)
  const [checking, setChecking] = useState(false)
  const { busy, error, run, setError } = useAction()
  const different = amount !== '' && Number(amount) !== r.declaredAmount
  const check = (e) => {
    e.preventDefault()
    setError('')
    setChecking(true)
  }
  const confirm = () =>
    run(async () => {
      await backend.remittances.receive({ id: r.id, receivedAmount: Number(amount), comment, photo })
      await onDone()
      setChecking(false) // received, but the screen could not reload: show its message
    })
  return (
    <form className="card grid content-start gap-4" onSubmit={check}>
      <h2 className="text-xl font-bold">Réceptionner</h2>
      <label className="label">Montant compté (FCFA)
        <input className="field figure !text-3xl" inputMode="numeric" autoComplete="off" required
          value={amount && Number(amount).toLocaleString('fr-FR')} onChange={(e) => setAmount(digits(e.target.value).slice(0, 9))} />
      </label>
      {different && <p className="font-semibold text-alert">Écart de {fcfa(Math.abs(Number(amount) - r.declaredAmount))} avec le montant déclaré. Expliquez-le ci-dessous.</p>}
      <PhotoField label="Photo de l’argent reçu" tip="Étalez les billets : ils doivent tous être visibles." value={photo} onChange={setPhoto} />
      <label className="label">Commentaire {different ? '(obligatoire)' : '(facultatif)'}
        <textarea className="field py-2" rows="3" maxLength={1000} required={different} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <ErrorText>{!checking && error}</ErrorText>
      <button className="btn btn-main text-lg" disabled={!photo || !Number(amount) || (different && !comment.trim())}>
        Vérifier la réception
      </button>
      {checking && <ReceiveCheck remittance={r} amount={Number(amount)} busy={busy} error={error} onEdit={() => setChecking(false)} onConfirm={confirm} />}
    </form>
  )
}

/** @param {{ remittance: import('../../shared/database.js').Row<'remittances'>, onDone: () => any }} props */
function Cancel({ remittance, onDone }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useAction()
  if (!open) return <button className="btn btn-danger self-start justify-self-start" onClick={() => setOpen(true)}>Annuler cette recette</button>
  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      await backend.remittances.cancel({ id: remittance.id, reason, status: remittance.status })
      await onDone()
    })
  }
  return (
    <form className="card grid content-start gap-3" onSubmit={submit}>
      <h2 className="text-xl font-bold">Annuler cette recette</h2>
      <p className="muted">C’est définitif. Le superviseur devra refaire la saisie et la signature{remittance.status === STATUS.RECEIVED && ', puis le trésorier la réception'}.</p>
      <label className="label">Motif
        <textarea className="field py-2" rows="3" maxLength={1000} required value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-danger" disabled={busy || !reason.trim()}>Confirmer l’annulation</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Garder la recette</button>
      </div>
    </form>
  )
}
