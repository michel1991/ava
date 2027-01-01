import { useState } from 'react'
import { backend } from '../../backend/index.js'
import { Async, ErrorText } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import { PERMISSION_GROUPS, PERMISSION_LABELS } from '../../shared/ui/messages.js'
import { REQUIRES } from '../domain/permissions.js'

const toKey = (label) =>
  label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^[^A-Z]+|_+$/g, '').slice(0, 40)

export default function Roles() {
  const state = useLoad(() => backend.access.overview(), [])
  const [selected, setSelected] = useState('SUPERVISOR')
  const [newLabel, setNewLabel] = useState('')
  const { busy, error, run } = useAction()

  const change = (action) => run(async () => {
    try {
      await action()
    } finally {
      await state.reload() // the boxes always show what is really stored
    }
  })
  return (
    <Async state={state}>
      {({ roles, granted, profiles }) => {
        const role = roles.find((r) => r.key === selected) ?? roles[0]
        const held = new Set(granted.filter((g) => g.roleKey === role.key).map((g) => g.permission))
        const people = profiles.filter((p) => p.roleKey === role.key).length
        const toggle = (permission) =>
          change(() =>
            held.has(permission)
              ? backend.access.revoke(role.key, permission)
              : backend.access.grant(role.key, [permission, ...(REQUIRES[permission] ?? [])].filter((p) => !held.has(p)))
          )
        const neededBy = (permission) => [...held].filter((p) => REQUIRES[p]?.includes(permission))
        return (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
            <p className="max-w-prose">Choisissez un rôle, puis cochez ce qu’il peut faire. Le changement s’applique tout de suite.</p>
            <div className="chips" role="group" aria-label="Rôle">
              {roles.map((r) => <button key={r.key} className="chip" aria-pressed={r.key === role.key} onClick={() => setSelected(r.key)}>{r.label}</button>)}
            </div>
            <ErrorText>{error}</ErrorText>
            <div className="grid gap-4 md:grid-cols-2" aria-busy={busy}>
              {PERMISSION_GROUPS.map(([group, permissions], i) => (
                // No <legend>: Safari draws it across the top edge of the card.
                <fieldset key={group} className="card grid content-start" disabled={busy} aria-labelledby={`permissions-${i}`}>
                  <h2 id={`permissions-${i}`} className="mb-2 text-lg font-bold">{group}</h2>
                  {Object.entries(permissions).map(([permission, label]) => {
                    const users = held.has(permission) ? neededBy(permission) : []
                    return (
                      <label key={permission} className="flex min-h-11 items-center gap-3 py-1.5">
                        <input type="checkbox" className="h-6 w-6 shrink-0 accent-neutral-900 dark:accent-taxi" checked={held.has(permission)} disabled={users.length > 0} onChange={() => toggle(permission)} />
                        <span>{label}{users.length > 0 && <span className="muted block">Nécessaire pour : {PERMISSION_LABELS[users[0]].toLowerCase()}</span>}</span>
                      </label>
                    )
                  })}
                </fieldset>
              ))}
            </div>
            <p className="muted max-w-prose">Une règle ne se règle pas ici : la personne qui envoie une recette ne peut jamais la réceptionner elle-même.</p>
            {!role.isSystem && (
              <div className="grid gap-1">
                <button className="btn btn-danger justify-self-start" disabled={busy || people > 0} onClick={() => change(() => backend.access.deleteRole(role.key))}>Supprimer le rôle « {role.label} »</button>
                {people > 0 && <span className="muted">{people} compte{people > 1 ? 's' : ''} l’utilise{people > 1 ? 'nt' : ''} encore.</span>}
              </div>
            )}
            <form className="card flex flex-wrap items-end gap-3" onSubmit={(e) => {
              e.preventDefault()
              const key = toKey(newLabel)
              change(async () => {
                await backend.access.createRole(key, newLabel.trim())
                setSelected(key)
                setNewLabel('')
              })
            }}>
              <label className="label min-w-0 flex-1 basis-56">Créer un autre rôle
                <input className="field" maxLength={60} placeholder="Ex. : Mécanicien" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
              </label>
              <button className="btn btn-main" disabled={busy || toKey(newLabel).length < 2}>Créer</button>
            </form>
          </div>
        )
      }}
    </Async>
  )
}
