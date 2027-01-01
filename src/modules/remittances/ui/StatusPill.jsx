import { discrepancy, isOverdue } from '../domain/remittance.js'
import { fcfa } from '../../shared/ui/components.jsx'

export const STATUS_LABELS = { SENT: 'Envoyée', RECEIVED: 'Réceptionnée', CANCELLED: 'Annulée' }
const STYLE = {
  SENT: 'bg-taxi text-neutral-900',
  RECEIVED: 'bg-green-700 text-white',
  CANCELLED: 'bg-neutral-300 text-neutral-900 dark:bg-neutral-700 dark:text-neutral-100',
}
/** @param {{ remittance: import('../domain/remittance.js').Remittance }} props */
export function StatusPill({ remittance: r }) {
  const gap = discrepancy(r)
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={`badge ${STYLE[r.status]}`}>{STATUS_LABELS[r.status]}</span>
      {isOverdue(r) && <span className="badge bg-alert text-white">En retard</span>}
      {gap !== 0 && <span className="badge bg-alert text-white">Écart {gap > 0 ? '+' : '−'}{fcfa(Math.abs(gap))}</span>}
    </span>
  )
}
