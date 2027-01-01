import { useState } from 'react'
import { fmtDate } from '../../../lib/image.js'
import { DEMO, store } from '../../../lib/store.js'
import { backend } from '../../backend/index.js'
import { Async, Empty } from '../../shared/ui/components.jsx'
import { useLoad } from '../../shared/ui/hooks.js'
import { ACTIONS, describe } from './describe.js'

async function load(action) {
  const [entries, { roles }, vehicles] = await Promise.all([backend.activity.list({ action }), backend.access.overview(), store.listVehicles()])
  const plates = [...entries.filter((e) => e.tableName === 'vehicles').map((e) => e.record), ...vehicles].map((v) => [v.id, v.plate])
  return { entries, names: { vehicles: Object.fromEntries(plates), roles: Object.fromEntries(roles.map((r) => [r.key, r.label])) } }
}

// The database writes the log, so the demo has none.
export default function ActivityLog() {
  return DEMO ? <Empty>Le journal est tenu par la base de données : il n’existe pas en mode démo.</Empty> : <Entries />
}

function Entries() {
  const [action, setAction] = useState(/** @type {string|undefined} */ (undefined))
  const state = useLoad(() => load(action), [action])
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="chips" role="group" aria-label="Filtrer">
        <button className="chip" aria-pressed={!action} onClick={() => setAction(undefined)}>Tout</button>
        <button className="chip" aria-pressed={action === 'DELETE'} onClick={() => setAction('DELETE')}>Suppressions</button>
        <button className="chip" onClick={state.reload}>Actualiser</button>
      </div>
      <p className="muted">Suppressions de fiches, et changements des rôles, des droits et des comptes. Les 200 derniers sont affichés.</p>
      <Async state={state}>
        {({ entries, names }) => entries.length ? (
          <ul className="grid gap-3">
            {entries.map((e) => {
              const { title, details } = describe(e, names)
              return (
                <li key={e.id} className="card grid grid-cols-[minmax(0,1fr)] gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge bg-neutral-900 text-white dark:bg-neutral-200 dark:text-neutral-900">{ACTIONS[e.action]}</span>
                    <b className="break-words">{title}</b>
                  </div>
                  {details.length > 0 && <p className="break-words">{details.join(' · ')}</p>}
                  <p className="muted">{fmtDate(e.occurredAt)} · {e.actorName ? `par ${e.actorName}` : 'par le serveur ou la console de la base'}</p>
                </li>
              )
            })}
          </ul>
        ) : <Empty>Rien dans le journal.</Empty>}
      </Async>
    </div>
  )
}
