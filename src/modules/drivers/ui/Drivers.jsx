import { useState } from 'react'
import { backend } from '../../backend/index.js'
import { useCan } from '../../access/ui/session.jsx'
import { Async, Empty, ErrorText, Page } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'

/** @typedef {import('../../shared/database.js').Row<'drivers'>} Driver */

export default function Drivers() {
  const can = useCan()
  const [editing, setEditing] = useState(/** @type {Partial<Driver>} */ (null)) // a driver, or {} for a new one
  // Only an administrator can read the accounts, hence choose a supervisor or link a driver's account.
  const state = useLoad(async () => {
    const [drivers, access] = await Promise.all([backend.drivers.list(), can('access.manage') ? backend.access.overview() : null])
    return { drivers, profiles: access?.profiles.filter((p) => p.isActive) }
  }, [])
  const close = async () => (setEditing(null), state.reload())
  return (
    <Page title="Chauffeurs" action={!editing && <button className="btn btn-main w-full sm:w-auto" onClick={() => setEditing({})}>Ajouter un chauffeur</button>}>
      <Async state={state}>
        {({ drivers, profiles }) => (
          <>
            {editing && <DriverForm key={editing.id ?? 'new'} driver={editing} profiles={profiles} onDone={close} onCancel={() => setEditing(null)} />}
            {!drivers.length && !editing && <Empty>Aucun chauffeur. Ajoutez le premier pour pouvoir enregistrer une recette.</Empty>}
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {drivers.map((d) => (
                <li key={d.id} className={`card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 ${d.isActive ? '' : 'opacity-60'}`}>
                  <span className="min-w-0">
                    <b className="block truncate">{d.fullName}</b>
                    {d.phone ? <a className="muted inline-flex min-h-9 items-center underline" href={`tel:${d.phone.replace(/[^\d+]/g, '')}`}>{d.phone}</a> : <span className="muted">Pas de téléphone</span>}
                    {!d.isActive && <span className="muted block">Inactif</span>}
                  </span>
                  <button className="btn px-3 text-sm" onClick={() => (setEditing(d), scrollTo(0, 0))} aria-label={`Modifier ${d.fullName}`}>Modifier</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Async>
    </Page>
  )
}

/** @param {{ driver: Partial<Driver>, profiles?: import('../../shared/database.js').Row<'profiles'>[], onDone: () => any, onCancel: () => void }} props */
function DriverForm({ driver, profiles, onDone, onCancel }) {
  const [form, setForm] = useState({
    fullName: driver.fullName ?? '', phone: driver.phone ?? '', isActive: driver.isActive ?? true,
    supervisorId: driver.supervisorId ?? '', userId: driver.userId ?? '',
  })
  const { busy, error, run } = useAction()
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      /** @type {Partial<Driver>} */
      const row = { fullName: form.fullName.trim(), phone: form.phone.trim() || null, isActive: form.isActive }
      if (driver.id) row.id = driver.id
      if (profiles) Object.assign(row, { supervisorId: form.supervisorId || null, userId: form.userId || null })
      await backend.drivers.save(row)
      await onDone()
    })
  }
  return (
    <form className="card grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <h2 className="text-xl font-bold sm:col-span-2">{driver.id ? 'Modifier le chauffeur' : 'Nouveau chauffeur'}</h2>
      <label className="label">Nom complet
        <input className="field" required maxLength={120} value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
      </label>
      <label className="label">Téléphone
        <input className="field" type="tel" maxLength={40} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
      </label>
      {profiles && (
        <>
          <label className="label">Superviseur
            <select className="field" value={form.supervisorId} onChange={(e) => set({ supervisorId: e.target.value })}>
              <option value="">Tous les superviseurs</option>
              {profiles.filter((p) => p.roleKey !== 'DRIVER').map((p) => <option key={p.userId} value={p.userId}>{p.fullName || p.email}</option>)}
            </select>
          </label>
          <label className="label">Compte du chauffeur (facultatif)
            <select className="field" value={form.userId} onChange={(e) => set({ userId: e.target.value })}>
              <option value="">Aucun compte</option>
              {profiles.map((p) => <option key={p.userId} value={p.userId}>{p.fullName || p.email}</option>)}
            </select>
          </label>
        </>
      )}
      {driver.id && (
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" className="h-6 w-6" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Actif
        </label>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button className="btn btn-main" disabled={busy || !form.fullName.trim()}>Enregistrer</button>
        <button type="button" className="btn" onClick={onCancel}>Fermer</button>
      </div>
    </form>
  )
}
