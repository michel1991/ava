import { useState } from 'react'
import { fmtDate } from '../../../lib/image.js'
import { backend } from '../../backend/index.js'
import { Async, Empty } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import { traceStack } from '../sourceTrace.js'

/** @typedef {import('../../shared/database.js').Row<'errorLogs'>} ErrorRow */

// Same code and same message = same problem, whatever the number of times it happened.
/** @param {ErrorRow[]} rows */
function group(rows) {
  const groups = /** @type {Map<string, ErrorRow & { ids: string[], users: Set<string> }>} */ (new Map())
  for (const e of rows) {
    const key = `${e.source}|${e.code}|${e.message}`
    if (!groups.has(key)) groups.set(key, { ...e, ids: [], users: new Set() })
    groups.get(key).ids.push(e.id)
    groups.get(key).users.add(e.userId)
  }
  return [...groups.values()]
}
/** @param {ErrorRow} e */
const report = (e, stack = e.stack) =>
  [
    `[${e.source}] ${e.code}: ${e.message}`, `Version ${e.appVersion} · ${e.route || '-'} · ${e.createdAt}`,
    e.requestId && `Request ${e.requestId}`, e.userAgent, JSON.stringify(e.context), stack,
  ].filter(Boolean).join('\n')

export default function ErrorLog() {
  const [all, setAll] = useState(false)
  const [copied, setCopied] = useState(null)
  const [traced, setTraced] = useState({}) // error id -> stack with the original file names
  const state = useLoad(() => backend.errors.list(), [])
  const { busy, run } = useAction()
  /** @param {ErrorRow} e */
  const trace = async (e) => {
    const stack = traced[e.id] ?? (await traceStack(e.stack))
    setTraced((t) => ({ ...t, [e.id]: stack }))
    return stack
  }
  /** @param {ErrorRow} e */
  const copy = async (e) => navigator.clipboard.writeText(report(e, await trace(e))).then(() => setCopied(e.id), () => {})
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="chips" role="group" aria-label="Filtrer">
        <button className="chip" aria-pressed={!all} onClick={() => setAll(false)}>À corriger</button>
        <button className="chip" aria-pressed={all} onClick={() => setAll(true)}>Toutes</button>
        <button className="chip" onClick={state.reload}>Actualiser</button>
      </div>
      <Async state={state}>
        {(rows) => {
          const groups = group(rows.filter((e) => all || !e.resolvedAt))
          if (!groups.length) return <Empty>Aucune erreur signalée.</Empty>
          return (
            <ul className="grid gap-3">
              {groups.map((e) => (
                <li key={e.id} className="card grid grid-cols-[minmax(0,1fr)] gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge bg-neutral-900 text-white dark:bg-neutral-200 dark:text-neutral-900">{e.source === 'server' ? 'Serveur' : 'Navigateur'}</span>
                    <b className="break-all">{e.code}</b>
                    <span className="muted">{e.ids.length} fois · {e.users.size} personne{e.users.size > 1 ? 's' : ''} · dernière : {fmtDate(e.createdAt)} · version {e.appVersion}</span>
                  </div>
                  <p className="break-words">{e.message}</p>
                  <details onToggle={(ev) => ev.currentTarget.open && trace(e)}>
                    <summary className="min-h-11 cursor-pointer content-center font-semibold">Détail technique</summary>
                    <pre className="max-h-80 overflow-auto rounded-xl bg-neutral-900 p-3 text-xs text-neutral-100">{report(e, traced[e.id])}</pre>
                  </details>
                  <div className="flex flex-wrap gap-2">
                    {navigator.clipboard && <button className="btn px-3 text-sm" onClick={() => copy(e)}>{copied === e.id ? 'Copié' : 'Copier le détail'}</button>}
                    {!e.resolvedAt && <button className="btn px-3 text-sm" disabled={busy} onClick={() => run(async () => (await backend.errors.resolve(e.ids), await state.reload()))}>Marquer comme corrigée</button>}
                  </div>
                </li>
              ))}
            </ul>
          )
        }}
      </Async>
    </div>
  )
}
