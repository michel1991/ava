import { useRef, useState } from 'react'
import { copyNotice, noticeFor, noticeLinks, shareNotice } from './notice.js'

/**
 * Tells the person that nobody is warned automatically, and opens a ready message in the app they choose.
 * The app cannot know whether the message was really sent, so it never says so.
 * @param {{ subject: string, text: string, path: string, saved: string }} props
 */
export default function NotifyBanner({ subject, text, path, saved }) {
  const [showLinks, setShowLinks] = useState(false)
  const [copied, setCopied] = useState('')
  const field = useRef(null)
  const message = noticeFor(text, path)
  const copy = async () => {
    field.current.select() // ready for a copy by hand when the browser refuses
    setCopied((await copyNotice(message)) ? 'Message copié. Collez-le où vous voulez.' : 'Le message est sélectionné : copiez-le (Ctrl+C), puis collez-le où vous voulez.')
  }
  return (
    <section aria-label="Prévenir quelqu’un" className="grid gap-3 rounded-2xl border-4 border-alert bg-taxi p-4 text-neutral-900">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-alert text-2xl font-bold text-white">!</span>
        <h2 className="text-xl leading-tight font-bold">Attention : l’appli ne prévient personne</h2>
      </div>
      <p>{saved} Le message est déjà écrit : choisissez à qui l’envoyer.</p>
      {showLinks ? (
        <div className="grid grid-cols-2 gap-3">
          {noticeLinks(subject, message).map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noreferrer" className="btn border-neutral-900 bg-neutral-900 text-taxi">{label}</a>
          ))}
          <button className="btn col-span-2 border-neutral-900" onClick={copy}>Copier le message</button>
          <textarea ref={field} readOnly rows={4} aria-label="Message à envoyer" value={message} className="col-span-2 w-full rounded-xl bg-white p-3 text-sm" />
          <p role="status" className="col-span-2 font-semibold empty:hidden">{copied}</p>
        </div>
      ) : (
        <button className="btn border-neutral-900 bg-neutral-900 text-lg text-taxi" onClick={async () => setShowLinks(!(await shareNotice(message)))}>Prévenir</button>
      )}
    </section>
  )
}
