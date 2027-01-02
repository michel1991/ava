import { useEffect, useState } from 'react'
import { store } from '../lib/store.js'
import { reportError } from '../lib/errorReporter.js'
import { fmtDate, fmtNum } from '../lib/image.js'
import { ZONES } from '../lib/zones.js'
import { useCan } from '../modules/access/ui/session.jsx'
import { deletionMessage } from '../modules/shared/ui/messages.js'
import { analysed, CarDiagram, Lightbox, PhotoBoxes, zoneState } from './ui.jsx'

export default function InspectionView({ id }) {
  const can = useCan()
  const [i, setI] = useState(/** @type {import('../modules/shared/database.js').Row<'inspections'>|false} */ (null))
  const [before, setBefore] = useState(/** @type {Record<string, import('../modules/shared/database.js').Row<'inspections'>>} */ ({})) // zone -> contrôle précédent qui a cette zone
  const [urls, setUrls] = useState({})
  const [big, setBig] = useState(null)
  const [sure, setSure] = useState(false)
  const [notDeleted, setNotDeleted] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    ;(async () => {
      const ins = await store.getInspection(id)
      if (!ins) return setI(false)
      const all = await store.listInspections(ins.vehicleId)
      const older = all.filter((x) => x.createdAt < ins.createdAt)
      const b = Object.fromEntries(ZONES.map((z) => [z.key, older.find((x) => x.photos?.[z.key])]))
      setI(ins)
      setBefore(b)
      setUrls(await store.photoUrls([...Object.values(ins.photos || {}), ...ZONES.map((z) => b[z.key]?.photos[z.key])]))
    })().catch((e) => (reportError(e), setErr('Chargement impossible. Vérifiez la connexion.')))
  }, [id])

  if (err) return <p className="font-semibold text-alert">{err}</p>
  if (i === null) return <p className="text-neutral-500">Chargement…</p>
  if (i === false) return <p>Contrôle introuvable. <a className="underline" href="#/">Retour</a></p>

  const newZones = ZONES.filter((z) => zoneState(i, z.key) === 'new')

  const back = `#/v/${i.vehicleId}`
  async function remove() {
    if (!sure) return setSure(true)
    try {
      setNotDeleted('')
      await store.deleteInspection(i)
      location.hash = back
    } catch (e) {
      reportError(e)
      setNotDeleted(deletionMessage(e))
    }
  }

  return (
    <div className="grid gap-6">
      <a href={back} className="font-semibold">← Véhicule</a>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="grid content-start gap-4">
          <div>
            <h1 className="text-4xl font-bold leading-none" style={{ fontFamily: 'Barlow Condensed' }}>Contrôle du {fmtDate(i.createdAt)}</h1>
            <p className="mt-2 text-sm text-neutral-500">
              {i.author || ''}
              {i.km ? ` · ${fmtNum(i.km)} km` : ''}
              {i.driver ? ` · chauffeur : ${i.driver}` : ''}
            </p>
            {i.note && <p className="mt-2">{i.note}</p>}
          </div>
          {i.newCount > 0 ? (
            <div className="rounded-2xl bg-alert p-4 text-white">
              <b className="block text-3xl leading-none" style={{ fontFamily: 'Barlow Condensed' }}>
                {i.newCount} nouveau{i.newCount > 1 ? 'x' : ''} dégât{i.newCount > 1 ? 's' : ''}
              </b>
              {newZones.map((z) => z.label).join(', ')}
            </div>
          ) : (
            <div className={`rounded-2xl bg-neutral-200 p-4 dark:bg-neutral-800 ${analysed(i) ? '' : 'border-4 border-taxi'}`}>
              <b className="block text-3xl leading-none" style={{ fontFamily: 'Barlow Condensed' }}>{analysed(i) ? 'Aucun nouveau dégât détecté' : 'Non vérifié par l’IA'}</b>
              {analysed(i) ? 'Vérifiez quand même les photos côte à côte ci-contre.' : 'Comparez à l’œil les photos côte à côte ci-contre.'}
            </div>
          )}
          <div className="card">
            <CarDiagram inspection={i} onZone={(k) => document.getElementById('z-' + k)?.scrollIntoView({ behavior: 'smooth' })} />
          </div>
        </div>

        <div className="grid content-start gap-4">
          {ZONES.filter((z) => i.photos?.[z.key]).map((z) => {
            const b = before[z.key]
            const dets = i.detections?.[z.key]
            return (
              <section key={z.key} id={'z-' + z.key} className="card grid gap-3 scroll-mt-4">
                <h2 className="text-xl font-bold">{z.label}</h2>
                <div className="grid grid-cols-2 gap-2">
                  <figure className="grid gap-1">
                    <PhotoBoxes src={urls[b?.photos[z.key]]} detections={b?.detections?.[z.key]} alt={`${z.label}, avant`} onOpen={() => setBig(urls[b?.photos[z.key]])} />
                    <figcaption className="text-xs text-neutral-500">{b ? `Avant · ${fmtDate(b.createdAt)}` : 'Premier contrôle'}</figcaption>
                  </figure>
                  <figure className="grid gap-1">
                    <PhotoBoxes src={urls[i.photos[z.key]]} detections={dets} alt={`${z.label}, ce contrôle`} onOpen={() => setBig(urls[i.photos[z.key]])} />
                    <figcaption className="text-xs text-neutral-500">Ce contrôle</figcaption>
                  </figure>
                </div>
                {dets?.length ? (
                  <ul className="grid gap-1">
                    {dets.map((d, n) => (
                      <li key={n} className="flex flex-wrap items-center gap-2">
                        <span className={`badge ${d.isNew ? 'bg-alert text-white' : 'bg-taxi text-neutral-900'}`}>{d.isNew ? 'Nouveau' : d.baseline ? 'Référence' : 'Connu'}</span>
                        {d.label} <span className="text-sm text-neutral-500">({Math.round(d.score * 100)} %)</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-neutral-500">{dets ? 'Aucun dégât détecté.' : z.ai ? 'Pas d’analyse IA pour cette photo.' : 'Zone vérifiée à l’œil.'}</p>
                )}
              </section>
            )
          })}
        </div>
      </div>
      {notDeleted && <p role="alert" className="font-semibold text-alert">{notDeleted}</p>}
      {can('inspection.delete') && <button className="btn btn-danger justify-self-start" onClick={remove} onBlur={() => setSure(false)}>
        {sure ? 'Confirmer la suppression' : 'Supprimer ce contrôle'}
      </button>}
      <Lightbox src={big} onClose={() => setBig(null)} />
    </div>
  )
}
