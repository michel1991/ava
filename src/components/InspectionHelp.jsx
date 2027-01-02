import { useEffect, useRef, useState } from 'react'
import { ZONES } from '../lib/zones.js'
import HelpVideo from './HelpVideo.jsx'
import { CarPicture, DENT, OUTLINES } from './carDrawings.jsx'

// Aide du contrôle, à lire en une minute. Elle s'ouvre par-dessus l'écran, qui reste monté : photos et saisie sont gardées.
// Elle est dans le code principal et non chargée à l'ouverture : quelques Ko, et elle s'ouvre même quand le réseau vient de couper.

/** Copie d'un bouton de l'écran : une image, pas un vrai bouton. */
const Key = ({ main = false, children }) => (
  <span aria-hidden="true" className={`btn pointer-events-none ${main ? 'btn-main' : ''}`}>{children}</span>
)
/** Une étape : numéro, titre court, explication, puis l'image. */
const Step = ({ n, title, text, children }) => (
  <li className="grid gap-3 border-t border-neutral-300 pt-5 dark:border-neutral-700">
    <h3 className="flex items-center gap-3 text-xl font-bold">
      <span aria-hidden="true" className="figure grid h-10 w-10 shrink-0 place-items-center rounded-full bg-taxi text-2xl text-neutral-900">{n}</span>
      {title}
    </h3>
    <p className="text-lg">{text}</p>
    {children}
  </li>
)

export function Guide() {
  return (
    <ol className="grid gap-6">
      <Step n={1} title="Touchez « Activer »" text="L’appli pourra chercher les dégâts sur vos photos. De préférence en Wi-Fi. Pas d’encadré jaune ? C’est déjà fait.">
        <div className="flex gap-3 rounded-2xl bg-taxi p-4 text-neutral-900">
          <span aria-hidden="true" className="btn pointer-events-none flex-1 border-neutral-900 bg-neutral-900 text-taxi">Activer</span>
          <span aria-hidden="true" className="btn pointer-events-none">Plus tard</span>
        </div>
      </Step>
      <Step n={2} title="Prenez les 6 photos" text="Touchez « Commencer les photos », puis le gros bouton rond jaune. Photo réussie ? « Garder ». Sinon, « Reprendre ». Un message vous prévient si elle est floue ou trop sombre. L’appli passe seule à la vue suivante.">
        <div className="grid grid-cols-3 gap-2">
          {ZONES.map((z) => (
            <div key={z.key} className="text-sm font-semibold"><CarPicture zone={z.key} />{z.label}</div>
          ))}
        </div>
      </Step>
      <Step n={3} title="Mettez-vous au même endroit" text="L’ancienne photo apparaît, transparente. Bougez jusqu’à ce que les deux voitures se superposent. Au premier contrôle, un contour de voiture la remplace.">
        <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
          <div>
            <CarPicture zone="avant"><Ghost dx={17} dy={-9} /></CarPicture>
            Pas encore
          </div>
          <div>
            <CarPicture zone="avant" className="outline-4 -outline-offset-4 outline-taxi" />
            <span aria-hidden="true">✓ </span>C’est bon
          </div>
        </div>
      </Step>
      <Step n={4} title="Regardez chaque photo" text="Rouge : dégât nouveau. Jaune : dégât déjà connu.">
        <div className="relative">
          <CarPicture zone="avant" alt="Exemple : un cadre rouge autour d’une bosse sur le pare-chocs">
            {DENT}
            <rect x="96" y="74" width="26" height="21" fill="none" stroke="#d7261e" strokeWidth="2.5" />
          </CarPicture>
          <span aria-hidden="true" className="absolute top-[49%] left-[60%] rounded bg-alert px-2 text-sm font-bold text-white">Bosse</span>
        </div>
        <p className="rounded-2xl border-4 border-taxi p-3 text-lg font-semibold">L’appli ne voit pas les rayures et peut se tromper. Regardez toujours vous-même.</p>
      </Step>
      <Step n={5} title="Enregistrez" text="Écrivez le kilométrage, puis touchez le bouton en bas.">
        <div className="card grid gap-3">
          <span aria-hidden="true" className="field flex items-center">85400</span>
          <Key main>Enregistrer le contrôle</Key>
        </div>
      </Step>
      <li className="card grid gap-1 text-lg">
        <h3 className="text-xl font-bold">Le réseau coupe ?</h3>
        <p>Gardez cette page ouverte : vos photos y restent. Touchez à nouveau « Enregistrer » quand le réseau revient.</p>
      </li>
    </ol>
  )
}
const Ghost = ({ dx, dy }) => (
  <svg x={dx} y={dy} width="160" height="120" viewBox="0 0 160 120" opacity=".5">
    <g fill="#fff" stroke="#173b59" strokeWidth="2">{OUTLINES.avant}</g>
  </svg>
)

export default function InspectionHelp() {
  const [open, setOpen] = useState(false)
  const dialog = useRef(null)

  // Une entrée d'historique pendant que l'aide est ouverte : le bouton Retour du téléphone ferme l'aide,
  // au lieu de quitter le contrôle et de perdre les photos.
  const show = () => (history.pushState({ help: true }, ''), setOpen(true))
  useEffect(() => {
    if (!open) return
    dialog.current.showModal()
    const onBack = () => setOpen(false)
    addEventListener('popstate', onBack)
    return () => removeEventListener('popstate', onBack)
  }, [open])
  const close = () => dialog.current.close()

  return (
    <>
      <button type="button" className="btn" onClick={show}>
        <span aria-hidden="true" className="figure grid h-6 w-6 place-items-center rounded-full bg-taxi text-lg text-neutral-900">?</span>
        Aide
      </button>
      {open && (
        <dialog ref={dialog} aria-labelledby="help-title" onClose={() => history.back()}
          className="m-0 h-dvh max-h-none w-full max-w-none overscroll-contain bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
          <div className="sticky top-0 z-10 bg-taxi text-neutral-900">
            <div className="mx-auto flex max-w-xl justify-end px-4 py-3">
              {/* « Fermer » tout court pouvait faire croire qu'on ferme l'appli. */}
              <button type="button" className="btn" onClick={close}>Fermer l’aide</button>
            </div>
          </div>
          <div className="mx-auto grid max-w-xl gap-6 px-4 pt-5 pb-8">
            <h2 id="help-title" className="h1">Aide : faire un contrôle</h2>
            <p className="text-lg font-semibold">Vos photos et votre saisie sont gardées pendant que vous lisez.</p>
            <HelpVideo />
            <Guide />
            <button type="button" className="btn btn-main text-lg" onClick={close}>Fermer l’aide</button>
          </div>
        </dialog>
      )}
    </>
  )
}
