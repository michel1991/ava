import { useState } from 'react'
import CheckDialog from '../modules/shared/ui/CheckDialog.jsx'

/** @typedef {{ state: 'checking'|'off'|'missing'|'loading'|'ready'|'failed', megabytes?: number, percent?: number }} Ai */

const size = (megabytes) => `À télécharger une seule fois${megabytes ? ` : environ ${megabytes}\u00a0Mo` : ''}. Mieux vaut être en Wi-Fi.`
const FAILED = 'Le téléchargement a échoué. Vos photos sont conservées : réessayez, ou continuez sans la détection.'

function Progress({ percent }) {
  return (
    <div className="grid gap-1" role="status">
      <b>{percent === undefined ? 'Préparation de la détection…' : `Téléchargement de la détection : ${percent}\u00a0%`}</b>
      <progress className="h-3 w-full accent-neutral-900 dark:accent-taxi" max="100" value={percent ?? 0} aria-label="Téléchargement" />
      <span>Vos photos seront vérifiées dès la fin.</span>
    </div>
  )
}

/** En haut du contrôle : propose la détection, sans l'imposer. @param {{ ai: Ai, onStart: () => void }} props */
export function DetectionBanner({ ai: { state, megabytes, percent }, onStart }) {
  const [later, setLater] = useState(false)
  if (state === 'checking') return null
  if (state === 'loading') return <div className="card"><Progress percent={percent} /></div>
  if (state === 'ready') return <p className="text-sm font-semibold" role="status">Détection des dégâts activée sur ce téléphone.</p>
  if (state === 'off') return <p className="text-sm font-semibold">Détection des dégâts non installée : comparez les photos à l’œil.</p>
  if (later) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">Détection des dégâts non activée</span>
        <button className="btn" onClick={() => (setLater(false), onStart())}>Activer</button>
      </div>
    )
  }
  return (
    <section aria-labelledby="detection" className="grid gap-3 rounded-2xl bg-taxi p-4 text-neutral-900">
      <h2 id="detection" className="text-xl font-bold">Repérer les dégâts automatiquement</h2>
      {state === 'failed'
        ? <p role="alert" className="font-semibold">{FAILED}</p>
        : <p>L’appli cherche les bosses, les vitres et les phares abîmés sur vos photos. Les rayures restent à vérifier à l’œil.</p>}
      <p className="text-sm">{size(megabytes)}</p>
      <div className="flex flex-wrap gap-3">
        <button className="btn flex-1 border-neutral-900 bg-neutral-900 text-lg text-taxi" onClick={onStart}>{state === 'failed' ? 'Réessayer' : 'Activer'}</button>
        <button className="btn" onClick={() => setLater(true)}>Plus tard</button>
      </div>
    </section>
  )
}

/**
 * À l'enregistrement, quand des photos n'ont pas été vérifiées : activer la détection, ou dire qu'on a regardé soi-même.
 * @param {{ ai: Ai, zones: string[], analysing: boolean, onStart: () => void, busy: boolean, error: string, onEdit: () => void, onConfirm: () => void }} props
 */
export function UncheckedPhotos({ ai: { state, megabytes, percent }, zones, analysing, onStart, ...dialog }) {
  const [looked, setLooked] = useState(false)
  return (
    <CheckDialog title="Dégâts non vérifiés par l’appli" yes="Enregistrer sans la détection" ready={looked} {...dialog}>
      <p>Photos concernées : <b>{zones.join(', ')}</b>.</p>
      {analysing && <p role="status" className="font-semibold">Vérification des photos…</p>}
      {state === 'loading' && <Progress percent={percent} />}
      {(state === 'missing' || state === 'failed') && (
        <div className="grid gap-2">
          {state === 'failed' && <p role="alert" className="font-semibold text-alert">{FAILED}</p>}
          <button type="button" className="btn btn-main text-lg" disabled={dialog.busy} onClick={onStart}>{state === 'failed' ? 'Réessayer' : 'Activer la détection'}</button>
          <span className="muted">{size(megabytes)}</span>
        </div>
      )}
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" className="h-7 w-7 shrink-0 accent-neutral-900 dark:accent-taxi" checked={looked} onChange={(e) => setLooked(e.target.checked)} />
        J’ai regardé chaque photo moi-même
      </label>
    </CheckDialog>
  )
}
