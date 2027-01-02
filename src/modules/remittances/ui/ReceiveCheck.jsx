import CheckDialog, { CheckLine } from '../../shared/ui/CheckDialog.jsx'
import { day, fcfa } from '../../shared/ui/components.jsx'

/**
 * Last look before a receipt, which can then only be cancelled.
 * @param {{ remittance: import('../../shared/database.js').Row<'remittances'>, amount: number, busy: boolean, error: string, onEdit: () => void, onConfirm: () => void }} props
 */
export default function ReceiveCheck({ remittance: r, amount, ...dialog }) {
  const gap = amount - r.declaredAmount
  return (
    <CheckDialog title="Vérifiez avant de réceptionner" yes="Oui, réceptionner" {...dialog}>
      <div className="grid gap-1">
        <b className="text-2xl break-words">{r.driverName}</b>
        <span>{day(r.businessDate)}</span>
      </div>
      <dl className="grid gap-2">
        <CheckLine label="Montant déclaré">{fcfa(r.declaredAmount)}</CheckLine>
        <CheckLine label="Montant reçu">{fcfa(amount)}</CheckLine>
        <CheckLine label="Écart" alert={gap !== 0}>{gap === 0 ? 'Aucun' : `${gap > 0 ? '+' : '−'}${fcfa(Math.abs(gap))}`}</CheckLine>
      </dl>
    </CheckDialog>
  )
}
