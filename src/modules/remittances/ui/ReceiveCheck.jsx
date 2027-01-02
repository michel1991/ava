import { useEffect, useRef } from 'react'
import { day, ErrorText, fcfa } from '../../shared/ui/components.jsx'

/**
 * Last look before a receipt, which can then only be cancelled. The form stays behind it, so « Modifier » loses nothing.
 * @param {{ remittance: import('../../shared/database.js').Row<'remittances'>, amount: number, busy: boolean, error: string, onEdit: () => void, onConfirm: () => void }} props
 */
export default function ReceiveCheck({ remittance: r, amount, busy, error, onEdit, onConfirm }) {
  const dialog = useRef(null)
  const openedAt = useRef(0)
  useEffect(() => {
    dialog.current.showModal()
    openedAt.current = performance.now()
  }, [])
  const gap = amount - r.declaredAmount
  const confirm = () => {
    if (performance.now() - openedAt.current < 600) return // second tap of a double tap on « Vérifier »
    onConfirm()
  }
  return (
    <dialog ref={dialog} aria-labelledby="receive-check" onCancel={(e) => busy && e.preventDefault()} onClose={onEdit}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-4 text-neutral-900 backdrop:bg-black/70 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="grid gap-4">
        <h2 id="receive-check" className="text-xl font-bold">Vérifiez avant de réceptionner</h2>
        <div className="grid gap-1">
          <b className="text-2xl break-words">{r.driverName}</b>
          <span>{day(r.businessDate)}</span>
        </div>
        <dl className="grid gap-2">
          <Line label="Montant déclaré">{fcfa(r.declaredAmount)}</Line>
          <Line label="Montant reçu">{fcfa(amount)}</Line>
          <Line label="Écart" alert={gap !== 0}>{gap === 0 ? 'Aucun' : `${gap > 0 ? '+' : '−'}${fcfa(Math.abs(gap))}`}</Line>
        </dl>
        <ErrorText>{error}</ErrorText>
        <div className="grid gap-3">
          <button type="button" className="btn text-lg" disabled={busy} onClick={() => dialog.current.close()}>Modifier</button>
          <button type="button" className="btn btn-main text-lg" disabled={busy} onClick={confirm}>{busy ? 'Envoi en cours…' : 'Oui, réceptionner'}</button>
        </div>
      </div>
    </dialog>
  )
}

/** @param {{ label: string, alert?: boolean, children: any }} props */
function Line({ label, alert = false, children }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-3 ${alert ? 'rounded-xl bg-alert p-3 text-white' : ''}`}>
      <dt className="font-semibold">{label}</dt>
      <dd className="figure ml-auto text-2xl">{children}</dd>
    </div>
  )
}
