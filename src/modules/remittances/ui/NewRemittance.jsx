import { useState } from 'react'
import { uuid } from '../../../lib/uuid.js'
import { backend } from '../../backend/index.js'
import { useSession } from '../../access/ui/session.jsx'
import { Async, day, digits, Empty, ErrorText, fcfa, Page, PhotoField, SignaturePad, useObjectUrl } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import { CONSENT, MAX_AGE_DAYS } from '../domain/remittance.js'

const localToday = (daysAgo = 0) =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60_000 - daysAgo * 86_400_000).toISOString().slice(0, 10)

// Two steps on the supervisor's phone: the supervisor fills in, then hands the phone to the driver to sign.
export default function NewRemittance() {
  const me = useSession()
  const drivers = useLoad(
    async () => (await backend.drivers.list()).filter((d) => d.isActive && (!d.supervisorId || d.supervisorId === me.id)), [me.id]
  )
  const [id] = useState(uuid) // kept across retries, so a network cut cannot create a duplicate
  const [form, setForm] = useState({ driverId: '', businessDate: localToday(), amount: '', photo: null })
  const [signing, setSigning] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const driver = drivers.data?.find((d) => d.id === form.driverId)

  if (signing) return <Sign id={id} form={form} driver={driver} supervisor={me.name} onBack={() => setSigning(false)} />
  const ready = driver && Number(form.amount) > 0 && form.businessDate && form.photo
  return (
    <Page title="Nouvelle recette" back={['#/remittances', 'Recettes']}>
      <Async state={drivers}>
        {(list) => !list.length ? (
          <Empty>Aucun chauffeur ne vous est rattaché. <a className="font-semibold underline" href="#/drivers">Ajoutez un chauffeur</a> d’abord.</Empty>
        ) : (
          <form className="card grid gap-4 md:grid-cols-2" onSubmit={(e) => (e.preventDefault(), setSigning(true), scrollTo(0, 0))}>
            <div className="grid content-start gap-4">
              <label className="label">Chauffeur
                <select className="field" required value={form.driverId} onChange={(e) => set({ driverId: e.target.value })}>
                  <option value="">Choisir…</option>
                  {list.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
                </select>
              </label>
              <label className="label">Journée de travail
                <input className="field" type="date" required min={localToday(MAX_AGE_DAYS)} max={localToday()} value={form.businessDate} onChange={(e) => set({ businessDate: e.target.value })} />
                <span className="muted font-normal">{MAX_AGE_DAYS} jours en arrière au maximum</span>
              </label>
              <label className="label">Montant reçu (FCFA)
                <input className="field figure !text-3xl" inputMode="numeric" autoComplete="off" required placeholder="25 000"
                  value={form.amount && Number(form.amount).toLocaleString('fr-FR')} onChange={(e) => set({ amount: digits(e.target.value).slice(0, 9) })} />
              </label>
            </div>
            <PhotoField label="Photo de l’argent" tip="Étalez les billets : ils doivent tous être visibles." value={form.photo} onChange={(photo) => set({ photo })} />
            <button className="btn btn-main text-lg md:col-span-2" disabled={!ready}>Passer à la signature du chauffeur</button>
          </form>
        )}
      </Async>
    </Page>
  )
}

/** @param {{ id: string, form: any, driver: import('../../shared/database.js').Row<'drivers'>, supervisor: string, onBack: () => void }} props */
function Sign({ id, form, driver, supervisor, onBack }) {
  const [consent, setConsent] = useState(false)
  const [signature, setSignature] = useState(null)
  const { busy, error, run } = useAction()
  const photo = useObjectUrl(form.photo)
  const submit = () =>
    run(async () => {
      await backend.remittances.send({
        id, driverId: driver.id, businessDate: form.businessDate, declaredAmount: Number(form.amount), consent, photo: form.photo, signature,
      })
      location.hash = `#/remittances/${id}`
    })
  return (
    <Page title={`À signer par ${driver.fullName}`}>
      <div className="card grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-3">
          <p>Je remets à <b>{supervisor}</b> ma recette du <b>{day(form.businessDate)}</b> :</p>
          <p className="figure text-5xl">{fcfa(form.amount)}</p>
          <img src={photo} alt="Argent remis" className="max-h-64 w-full rounded-xl object-contain" />
        </div>
        <div className="grid content-start gap-4">
          <label className="flex min-h-11 items-center gap-3 text-lg font-semibold">
            <input type="checkbox" className="h-7 w-7 accent-neutral-900 dark:accent-taxi" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            {CONSENT}
          </label>
          <SignaturePad onChange={setSignature} />
        </div>
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-col-reverse gap-3 sm:flex-row md:col-span-2">
          <button className="btn" onClick={onBack} disabled={busy}>Corriger la saisie</button>
          <button className="btn btn-main flex-1 text-lg" disabled={!consent || !signature || busy} onClick={submit}>
            {busy ? 'Envoi en cours…' : 'Valider et envoyer'}
          </button>
        </div>
      </div>
    </Page>
  )
}
