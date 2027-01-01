import { useEffect, useState } from 'react'
import { store } from '../lib/store.js'
import { reportError } from '../lib/errorReporter.js'
import { fmtDate, fmtNum } from '../lib/image.js'
import { cleanVehicle } from '../lib/vehicle.js'
import { useCan } from '../modules/access/ui/session.jsx'
import { deletionMessage } from '../modules/shared/ui/messages.js'
import { CarDiagram, StatusBadge } from './ui.jsx'
import VehicleFields from './VehicleFields.jsx'

/** @typedef {import('../modules/shared/database.js').Row<'vehicles'>} Vehicle */

/** @param {{ vehicle: Vehicle, onSaved: (vehicle: Vehicle) => void, onCancel: () => void }} props */
function EditVehicle({ vehicle, onSaved, onCancel }) {
  const [form, setForm] = useState({ plate: vehicle.plate, model: vehicle.model ?? '', color: vehicle.color ?? '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function save(e) {
    e.preventDefault()
    const changes = cleanVehicle(form)
    if (!changes) return
    setBusy(true)
    setErr('')
    try {
      onSaved(await store.updateVehicle(vehicle.id, changes))
    } catch (e) {
      reportError(e)
      setErr('Modification impossible. Vérifiez la connexion et réessayez : votre saisie est conservée.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="card grid gap-3">
      <h2 className="text-xl font-bold">Modifier le véhicule</h2>
      <VehicleFields form={form} setForm={setForm} />
      {err && <p role="alert" className="font-semibold text-alert">{err}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-main" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        <button type="button" className="btn" disabled={busy} onClick={onCancel}>Annuler</button>
      </div>
    </form>
  )
}

export default function VehicleView({ id }) {
  const can = useCan()
  const [v, setV] = useState(/** @type {Vehicle|false} */ (null))
  const [list, setList] = useState(/** @type {import('../modules/shared/database.js').Row<'inspections'>[]} */ ([]))
  const [err, setErr] = useState('')
  const [sure, setSure] = useState(false)
  const [notDeleted, setNotDeleted] = useState('')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    Promise.all([store.listVehicles(), store.listInspections(id)])
      .then(([vs, ins]) => (setV(vs.find((x) => x.id === id) || false), setList(ins)))
      .catch((e) => (reportError(e), setErr('Chargement impossible. Vérifiez la connexion.')))
  }, [id])

  if (err) return <p className="font-semibold text-alert">{err}</p>
  if (v === null) return <p className="text-neutral-500">Chargement…</p>
  if (v === false) return <p>Véhicule introuvable. <a className="underline" href="#/">Retour</a></p>

  const last = list[0]
  const km = list.find((i) => i.km)?.km
  const totalNew = list.reduce((s, i) => s + (i.newCount || 0), 0)

  async function remove() {
    if (!sure) return setSure(true)
    try {
      setNotDeleted('')
      await store.deleteVehicle(id)
      location.hash = '#/'
    } catch (e) {
      reportError(e)
      setNotDeleted(deletionMessage(e))
    }
  }

  return (
    <div className="grid gap-6">
      <a href="#/" className="font-semibold">← Véhicules</a>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="card">
          <CarDiagram inspection={last} />
          <p className="mt-2 text-center text-sm text-neutral-500">{last ? `État au ${fmtDate(last.createdAt)}` : 'Aucun contrôle'}</p>
        </div>
        <div className="grid content-start gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="plate text-2xl">{v.plate}</span>
            <h1 className="text-4xl font-bold leading-none" style={{ fontFamily: 'Barlow Condensed' }}>{v.model || 'Véhicule'}</h1>
            {v.color && <span className="text-neutral-500">{v.color}</span>}
            {can('vehicle.manage') && !editing && <button className="btn" onClick={() => setEditing(true)}>Modifier</button>}
          </div>
          {editing && <EditVehicle vehicle={v} onSaved={(row) => (setV(row), setEditing(false))} onCancel={() => setEditing(false)} />}
          <StatusBadge inspection={last} />
          <div className="grid grid-cols-3 gap-3">
            {[
              [list.length, 'contrôles'],
              [fmtNum(km), 'km au dernier relevé'],
              [totalNew, 'dégâts signalés'],
            ].map(([n, l]) => (
              <div key={l}>
                <b className="block text-4xl leading-none" style={{ fontFamily: 'Barlow Condensed' }}>{n}</b>
                <span className="text-sm text-neutral-500">{l}</span>
              </div>
            ))}
          </div>
          {can('inspection.create') && <a href={`#/v/${id}/nouveau`} className="btn btn-main text-lg">Nouveau contrôle</a>}

          <section className="grid gap-2">
            <h2 className="text-xl font-bold">Historique</h2>
            {list.map((i) => (
              <a key={i.id} href={`#/i/${i.id}`} className="card flex flex-wrap items-center gap-3 hover:outline-2 hover:outline-taxi">
                <div className="flex-1">
                  <b>{fmtDate(i.createdAt)}</b>
                  <div className="text-sm text-neutral-500">
                    {i.author || ''}
                    {i.km ? ` · ${fmtNum(i.km)} km` : ''}
                    {i.driver ? ` · ${i.driver}` : ''}
                  </div>
                </div>
                <StatusBadge inspection={i} />
              </a>
            ))}
            {!list.length && <p className="text-neutral-500">Faites le premier contrôle : il servira de référence.</p>}
          </section>
          {notDeleted && <p role="alert" className="font-semibold text-alert">{notDeleted}</p>}
          {can('vehicle.manage') && <button className="btn btn-danger justify-self-start" onClick={remove} onBlur={() => setSure(false)}>
            {sure ? `Confirmer : supprimer le véhicule et ses ${list.length} contrôles` : 'Supprimer ce véhicule'}
          </button>}
        </div>
      </div>
    </div>
  )
}
