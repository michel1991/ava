import { useEffect } from 'react'
import { fmtDate } from '../../../lib/image.js'
import { isOverdue } from '../../remittances/domain/remittance.js'
import { Async, day, Empty, fcfa, Page } from '../../shared/ui/components.jsx'
import { INCIDENT_KINDS } from '../../shared/ui/messages.js'
import { DISMISSIBLE } from '../domain/tasks.js'
import { useTasks } from './TasksProvider.jsx'

const remittance = (r) => `${r.driverName}, ${day(r.businessDate)}`
const sent = (r) => `${fcfa(r.declaredAmount)}, envoyée par ${r.supervisorName} le ${fmtDate(r.signedAt)}`
const incident = (i) => [INCIDENT_KINDS[i.kind], i.plate].filter(Boolean).join(' · ')

// [one, several, title of a line, its detail], in the order of the page.
const KINDS = {
  HANDLE_INCIDENT: ['incident à traiter', 'incidents à traiter', incident, (i) => `${i.reporterName}, ${fmtDate(i.createdAt)} : ${i.description}`],
  FOLLOW_INCIDENT: ['incident dont vous vous occupez', 'incidents dont vous vous occupez', incident, (i) => `${i.reporterName}, ${fmtDate(i.createdAt)} : ${i.description}`],
  RECEIVE_REMITTANCE: ['recette à réceptionner', 'recettes à réceptionner', remittance, sent],
  CHASE_REMITTANCE: ['recette en retard : prévenez le trésorier', 'recettes en retard : prévenez le trésorier', remittance, sent],
  SETTLE_EXPENSE: ['dépense à rembourser', 'dépenses à rembourser', (e) => `${e.authorName}, ${fcfa(e.amount)}`, (e) => `${fmtDate(e.createdAt)} : ${e.body}`],
  CHECK_DISCREPANCY: ['écart de montant à vérifier', 'écarts de montant à vérifier', remittance, (r) => `Déclaré : ${fcfa(r.declaredAmount)}. Compté : ${fcfa(r.receivedAmount)}.`],
  REMITTANCE_CANCELLED: ['recette annulée', 'recettes annulées', remittance, (r) => `Par ${r.cancelledByName} : ${r.cancelReason}`],
  INCIDENT_TAKEN: ['incident pris en charge', 'incidents pris en charge', incident, (i) => `${i.handlerName} s’en occupe depuis le ${fmtDate(i.handledAt)}.`],
  INCIDENT_RESOLVED: ['incident résolu', 'incidents résolus', incident, (i) => `Par ${i.resolvedByName} : ${i.resolution}`],
}

export default function Tasks() {
  const state = useTasks()
  useEffect(() => {
    if (state.data) state.reload() // opening the page shows the latest; at start-up the provider is already loading
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <Page title="À faire">
      <Async state={state}>
        {(tasks) => (
          <>
            {!tasks.length && <Empty>Rien à faire pour le moment.</Empty>}
            {Object.entries(KINDS).map(([type, [one, several, title, detail]]) => {
              const list = tasks.filter((t) => t.type === type)
              return list.length > 0 && (
                <section key={type} className="grid gap-2">
                  <h2 className="text-xl font-bold">{list.length} {list.length > 1 ? several : one}</h2>
                  <ul className="grid gap-2">
                    {list.map(({ id, path, record }) => (
                      <li key={id} className="card flex flex-wrap items-center gap-3">
                        <a href={path} className="grid min-w-0 flex-1 basis-56 gap-1">
                          <b>{title(record)}</b>
                          <span className="muted line-clamp-2 break-words">{detail(record)}</span>
                          {type === 'RECEIVE_REMITTANCE' && isOverdue(record) && <span className="font-semibold text-alert">En attente depuis plus de 24 h</span>}
                        </a>
                        {DISMISSIBLE.includes(type)
                          ? <button className="btn" onClick={() => state.dismiss(id)}>{type === 'CHECK_DISCREPANCY' ? 'C’est vérifié' : 'J’ai vu'}</button>
                          : <span aria-hidden="true" className="text-2xl">›</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </>
        )}
      </Async>
    </Page>
  )
}
