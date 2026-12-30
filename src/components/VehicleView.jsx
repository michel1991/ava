import { useEffect, useState } from 'react'
import { store } from '../lib/store.js'
import { reportError } from '../lib/errorReporter.js'
import { fmtDate, fmtNum } from '../lib/image.js'
import { useCan } from '../modules/access/ui/session.jsx'
import { CarDiagram, StatusBadge } from './ui.jsx'

export default function VehicleView({ id }) {
  const can = useCan()
  const [v, setV] = useState(null)
  const [list, setList] = useState([])
  const [err, setErr] = useState('')
  const [sure, setSure] = useState(false)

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
  const totalNew = list.reduce((s, i) => s + (i.new_count || 0), 0)

  async function remove() {
    if (!sure) return setSure(true)
    await store.deleteVehicle(id)
    location.hash = '#/'
  }

  return (
    <div className="grid gap-6">
      <a href="#/" className="font-semibold">← Véhicules</a>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="card">
          <CarDiagram inspection={last} />
          <p className="mt-2 text-center text-sm text-neutral-500">{last ? `État au ${fmtDate(last.created_at)}` : 'Aucun contrôle'}</p>
        </div>
        <div className="grid content-start gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="plate text-2xl">{v.plate}</span>
            <h1 className="text-4xl font-bold leading-none" style={{ fontFamily: 'Barlow Condensed' }}>{v.model || 'Véhicule'}</h1>
          </div>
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
                  <b>{fmtDate(i.created_at)}</b>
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
          {can('vehicle.manage') && <button className="btn btn-danger justify-self-start" onClick={remove} onBlur={() => setSure(false)}>
            {sure ? `Confirmer : supprimer le véhicule et ses ${list.length} contrôles` : 'Supprimer ce véhicule'}
          </button>}
        </div>
      </div>
    </div>
  )
}
