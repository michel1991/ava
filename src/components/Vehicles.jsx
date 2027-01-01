import { useEffect, useState } from 'react'
import { store } from '../lib/store.js'
import { reportError } from '../lib/errorReporter.js'
import { fmtDate } from '../lib/image.js'
import { cleanVehicle } from '../lib/vehicle.js'
import { useCan } from '../modules/access/ui/session.jsx'
import { StatusBadge } from './ui.jsx'
import VehicleFields from './VehicleFields.jsx'

export default function Vehicles() {
  const can = useCan()
  const [list, setList] = useState(/** @type {import('../modules/shared/database.js').Row<'vehicles'>[]} */ (null))
  const [latest, setLatest] = useState(/** @type {Record<string, import('../modules/shared/database.js').Row<'inspections'>>} */ ({}))
  const [form, setForm] = useState({ plate: '', model: '', color: '' })
  const [err, setErr] = useState('')

  const load = () =>
    Promise.all([store.listVehicles(), store.latestByVehicle()])
      .then(([v, l]) => (setList(v), setLatest(l)))
      .catch((e) => (reportError(e), setErr('Impossible de charger les véhicules. Vérifiez la connexion.')))
  useEffect(() => void load(), [])

  async function add(e) {
    e.preventDefault()
    const vehicle = cleanVehicle(form)
    if (!vehicle) return
    try {
      await store.addVehicle(vehicle)
      setForm({ plate: '', model: '', color: '' })
      load()
    } catch (e) {
      reportError(e)
      setErr('Ajout impossible.')
    }
  }

  const alerts = list?.filter((v) => latest[v.id]?.newCount > 0).length || 0

  return (
    <div className="grid gap-6">
      <section>
        <h1 className="text-4xl font-bold leading-none sm:text-5xl" style={{ fontFamily: 'Barlow Condensed' }}>
          {alerts ? `${alerts} véhicule${alerts > 1 ? 's' : ''} avec de nouveaux dégâts` : 'Vos véhicules'}
        </h1>
        <p className="mt-2 max-w-prose text-neutral-600 dark:text-neutral-400">
          À chaque contrôle, photographiez les mêmes zones. L’appli repère les dégâts et signale ceux qui n’étaient pas là au contrôle précédent.
        </p>
      </section>

      {err && <p className="font-semibold text-alert">{err}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list?.map((v) => (
          <a key={v.id} href={`#/v/${v.id}`} className="card grid gap-2 border-2 border-transparent hover:border-taxi">
            <span className="plate justify-self-start text-xl">{v.plate}</span>
            <span className="font-semibold">
              {v.model || 'Véhicule'}
              {v.color && <span className="font-normal"> · {v.color}</span>}
            </span>
            <span className="text-sm text-neutral-500">
              {latest[v.id] ? `Dernier contrôle : ${fmtDate(latest[v.id].createdAt)}` : 'Jamais contrôlé'}
            </span>
            <StatusBadge inspection={latest[v.id]} />
          </a>
        ))}
        {list && !list.length && <p className="text-neutral-500">Aucun véhicule. {can('vehicle.manage') && 'Ajoutez le premier ci-dessous.'}</p>}
      </div>

      {can('vehicle.manage') && <form onSubmit={add} className="card grid gap-3 sm:grid-cols-4 sm:items-end">
        <h2 className="text-xl font-bold sm:col-span-4">Ajouter un véhicule</h2>
        <VehicleFields form={form} setForm={setForm} />
        <button className="btn btn-main">Ajouter</button>
      </form>}
    </div>
  )
}
