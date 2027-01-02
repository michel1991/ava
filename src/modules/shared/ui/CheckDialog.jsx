import { useEffect, useRef } from 'react'
import { ErrorText } from './components.jsx'

/**
 * Last look before recording. The form stays behind it, so « Modifier » loses nothing.
 * @param {{ title: string, yes: string, ready?: boolean, busy: boolean, error: string, onEdit: () => void, onConfirm: () => void, children: any }} props
 */
export default function CheckDialog({ title, yes, ready = true, busy, error, onEdit, onConfirm, children }) {
  const dialog = useRef(null)
  const openedAt = useRef(0)
  useEffect(() => {
    dialog.current.showModal()
    openedAt.current = performance.now()
  }, [])
  const confirm = () => {
    if (performance.now() - openedAt.current < 600) return // second tap of a double tap on the button that opened it
    onConfirm()
  }
  return (
    <dialog ref={dialog} aria-labelledby="check-title" onCancel={(e) => busy && e.preventDefault()} onClose={onEdit}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-4 text-neutral-900 backdrop:bg-black/70 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="grid gap-4">
        <h2 id="check-title" className="text-xl font-bold">{title}</h2>
        {children}
        <ErrorText>{error}</ErrorText>
        <div className="grid gap-3">
          <button type="button" className="btn text-lg" disabled={busy} onClick={() => dialog.current.close()}>Modifier</button>
          <button type="button" className="btn btn-main text-lg" disabled={busy || !ready} onClick={confirm}>{busy ? 'Envoi en cours…' : yes}</button>
        </div>
      </div>
    </dialog>
  )
}

/** One line of the summary, inside a <dl>. @param {{ label: string, alert?: boolean, children: any }} props */
export function CheckLine({ label, alert = false, children }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-3 ${alert ? 'rounded-xl bg-alert p-3 text-white' : ''}`}>
      <dt className="font-semibold">{label}</dt>
      <dd className="figure ml-auto text-2xl">{children}</dd>
    </div>
  )
}
