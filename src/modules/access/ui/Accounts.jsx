import { useState } from 'react'
import { backend } from '../../backend/index.js'
import { useSession } from './session.jsx'
import { Async, ErrorText } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'

export default function Accounts() {
  const state = useLoad(() => backend.access.overview(), [])
  return (
    <Async state={state}>
      {({ roles, profiles }) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <NewAccount roles={roles} onDone={state.reload} />
          <ul className="grid gap-3 lg:grid-cols-2">
            {profiles.map((p) => <Account key={p.userId} profile={p} roles={roles} onDone={state.reload} />)}
          </ul>
        </div>
      )}
    </Async>
  )
}

/** @typedef {import('../../shared/database.js').Row<'roles'>} Role */

/** @param {{ profile: import('../../shared/database.js').Row<'profiles'>, roles: Role[], onDone: () => any }} props */
function Account({ profile: p, roles, onDone }) {
  const me = useSession()
  const [password, setPassword] = useState(null) // null = closed
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useAction()
  const update = (patch) => run(async () => (await backend.access.updateProfile(p.userId, patch), await onDone()))
  return (
    <li className={`card grid content-start gap-3 ${p.isActive ? '' : 'opacity-70'}`}>
      <div className="min-w-0">
        <b className="block truncate">{p.fullName || p.email}{p.userId === me.id && ' (vous)'}</b>
        <span className="muted block truncate">{p.email}</span>
      </div>
      <label className="label">Rôle
        <select className="field" value={p.roleKey ?? ''} disabled={busy} onChange={(e) => update({ roleKey: e.target.value || null })}>
          <option value="">Aucun accès</option>
          {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={`btn px-3 text-sm ${p.isActive ? 'btn-danger' : ''}`} disabled={busy} onClick={() => update({ isActive: !p.isActive })}>{p.isActive ? 'Désactiver' : 'Réactiver'}</button>
        {password === null && <button className="btn px-3 text-sm" onClick={() => (setPassword(''), setSaved(false))}>Changer le mot de passe</button>}
      </div>
      {password !== null && (
        <form className="grid gap-2" onSubmit={(e) => (e.preventDefault(), run(async () => (await backend.access.setPassword(p.userId, password), setPassword(null), setSaved(true))))}>
          <label className="label">Nouveau mot de passe
            <input className="field" type="text" autoComplete="off" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="btn justify-self-start" disabled={busy || password.length < 8}>Enregistrer</button>
        </form>
      )}
      {saved && <p role="status" className="font-semibold">Mot de passe changé.</p>}
      <ErrorText>{error}</ErrorText>
    </li>
  )
}

const EMPTY = { fullName: '', email: '', password: '', roleKey: '' }
/** @param {{ roles: Role[], onDone: () => any }} props */
function NewAccount({ roles, onDone }) {
  const [form, setForm] = useState(null)
  const { busy, error, run } = useAction()
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  if (!form) return <button className="btn btn-main justify-self-start" onClick={() => setForm(EMPTY)}>Créer un compte</button>
  return (
    <form className="card grid gap-4 sm:grid-cols-2" onSubmit={(e) => (e.preventDefault(), run(async () => (await backend.access.createAccount(form), setForm(null), await onDone())))}>
      <h2 className="text-xl font-bold sm:col-span-2">Nouveau compte</h2>
      <label className="label">Nom complet<input className="field" required maxLength={120} value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} /></label>
      <label className="label">Rôle
        <select className="field" required value={form.roleKey} onChange={(e) => set({ roleKey: e.target.value })}>
          <option value="">Choisir…</option>
          {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
      </label>
      <label className="label">E-mail<input className="field" type="email" autoComplete="off" required value={form.email} onChange={(e) => set({ email: e.target.value })} /></label>
      <label className="label">Mot de passe provisoire<input className="field" type="text" autoComplete="off" minLength={8} required value={form.password} onChange={(e) => set({ password: e.target.value })} /></label>
      {form.roleKey === 'DRIVER' && <p className="muted sm:col-span-2">Ensuite, ouvrez Chauffeurs et reliez ce compte à la fiche du chauffeur pour qu’il voie ses recettes.</p>}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button className="btn btn-main" disabled={busy}>Créer le compte</button>
        <button type="button" className="btn" onClick={() => setForm(null)}>Fermer</button>
      </div>
    </form>
  )
}
