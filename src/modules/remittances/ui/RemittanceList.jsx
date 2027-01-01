import { useState } from 'react'
import { fmtDate } from '../../../lib/image.js'
import { backend } from '../../backend/index.js'
import { useCan } from '../../access/ui/session.jsx'
import { Async, day, Empty, fcfa, Page } from '../../shared/ui/components.jsx'
import { useLoad } from '../../shared/ui/hooks.js'
import { STATUS_LABELS, StatusPill } from './StatusPill.jsx'

const PAGE = 50
const FILTERS = [['Non annulées', ['SENT', 'RECEIVED']], ...Object.entries(STATUS_LABELS).map(([key, label]) => [label, [key]])]

export default function RemittanceList() {
  const can = useCan()
  const [filter, setFilter] = useState(0)
  const [limit, setLimit] = useState(PAGE)
  const state = useLoad(() => backend.remittances.list({ status: FILTERS[filter][1], limit }), [filter, limit])
  return (
    <Page title="Recettes" action={can('remittance.send') && <a href="#/remittances/new" className="btn btn-main w-full sm:w-auto">Nouvelle recette</a>}>
      <div className="chips" role="group" aria-label="Filtrer par statut">
        {FILTERS.map(([label], i) => (
          <button key={label} className="chip" aria-pressed={filter === i} onClick={() => (setFilter(i), setLimit(PAGE))}>{label}</button>
        ))}
      </div>
      <Async state={state}>
        {(rows) => (
          <>
            {!rows.length && <Empty>{filter ? 'Aucune recette avec ce statut.' : 'Aucune recette pour le moment.'}</Empty>}
            <ul className="grid gap-2">
              {rows.map((r) => (
                <li key={r.id}>
                  <a href={`#/remittances/${r.id}`} className="card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-2 border-transparent hover:border-taxi md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_10rem]">
                    <span className="min-w-0">
                      <b className="block truncate">{r.driverName}</b>
                      <span className="muted">{day(r.businessDate)}</span>
                    </span>
                    <span className="muted hidden min-w-0 md:block">
                      <span className="block truncate">{r.supervisorName}</span>
                      {fmtDate(r.signedAt)}
                    </span>
                    <span className="order-last col-span-2 md:order-none md:col-span-1"><StatusPill remittance={r} /></span>
                    <span className="figure text-right text-2xl">{fcfa(r.receivedAmount ?? r.declaredAmount)}</span>
                  </a>
                </li>
              ))}
            </ul>
            {rows.length === limit && <button className="btn justify-self-center" onClick={() => setLimit(limit + PAGE)}>Afficher plus</button>}
          </>
        )}
      </Async>
    </Page>
  )
}
