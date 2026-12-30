import { useState } from 'react'
import { store } from '../lib/store.js'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await store.signIn(email.trim(), password)
    } catch (e) {
      if (e.code === 'invalid_credentials') setErr('E-mail ou mot de passe incorrect.')
      else if (e.code === 'user_banned') setErr('Ce compte est désactivé.')
      else setErr(`Connexion impossible : le serveur ne répond pas correctement (${e.code || e.status || 'réseau'}).`)
    }
    setBusy(false)
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-taxi p-4">
      <form onSubmit={submit} className="grid w-full max-w-sm gap-4 rounded-3xl bg-white p-6 text-neutral-900 shadow-xl">
        <img src="./icon.svg" alt="" className="h-14 w-14 rounded-2xl" />
        <h1 className="text-4xl font-bold leading-none" style={{ fontFamily: 'Barlow Condensed' }}>
          Contrôle véhicule
        </h1>
        <label className="grid gap-1 font-semibold">
          E-mail
          <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="grid gap-1 font-semibold">
          Mot de passe
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {err && <p className="font-semibold text-alert">{err}</p>}
        <button className="btn btn-main" disabled={busy}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
        <p className="text-sm text-neutral-500">Les comptes sont créés par l’administrateur.</p>
      </form>
    </div>
  )
}
