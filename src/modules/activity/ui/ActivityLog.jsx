import { useState } from 'react'
import { fmtDate } from '../../../lib/image.js'
import { DEMO, store } from '../../../lib/store.js'
import { backend } from '../../backend/index.js'
import { Async, Empty, ErrorText } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import { ACTIONS, describe } from './describe.js'

const PAGE = 100

/** @typedef {import('./describe.js').Entry} Entry */
/** @param {Entry[]} entries A deleted vehicle is only known by its own line in the log. */
const namesFrom = (entries, roles, vehicles) => ({
  vehicles: Object.fromEntries([...entries.filter((e) => e.tableName === 'vehicles').map((e) => e.record), ...vehicles].map((v) => [v.id, v.plate])),
  roles: Object.fromEntries(roles.map((r) => [r.key, r.label])),
})

// The database writes the log, so the demo has none.
export default function ActivityLog() {
  return DEMO ? <Empty>Le journal est tenu par la base de données : il n’existe pas en mode démo.</Empty> : <Filter />
}

function Filter() {
  const [action, setAction] = useState(/** @type {string|undefined} */ (undefined))
  const [turn, setTurn] = useState(0)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="chips flex-wrap" role="group" aria-label="Filtrer">
        <button className="chip" aria-pressed={!action} onClick={() => setAction(undefined)}>Tout</button>
        <button className="chip" aria-pressed={action === 'DELETE'} onClick={() => setAction('DELETE')}>Suppressions</button>
        <button className="chip" onClick={() => setTurn(turn + 1)}>Actualiser</button>
      </div>
      <p className="muted">Suppressions de fiches, et changements des rôles, des droits et des comptes.</p>
      <Entries key={`${action} ${turn}`} action={action} />
    </div>
  )
}

/** @param {{ action?: string }} props */
function Entries({ action }) {
  const state = useLoad(() => Promise.all([backend.activity.list({ action, limit: PAGE }), backend.access.overview(), store.listVehicles()]), [])
  const [older, setOlder] = useState(/** @type {Entry[][]} */ ([]))
  const { busy, error, run } = useAction()
  return (
    <Async state={state}>
      {([first, { roles }, vehicles]) => {
        const pages = [first, ...older]
        const entries = pages.flat()
        const names = namesFrom(entries, roles, vehicles)
        const more = () => run(async () => {
          const next = await backend.activity.list({ action, before: entries.at(-1).id, limit: PAGE })
          setOlder((o) => [...o, next])
        })
        if (!entries.length) return <Empty>Rien dans le journal.</Empty>
        return <>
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
          <ErrorText>{error}</ErrorText>
          {pages.at(-1).length === PAGE && <button className="btn justify-self-center" disabled={busy} onClick={more}>{busy ? 'Chargement…' : 'Afficher plus'}</button>}
        </>
      }}
    </Async>
  )
}
