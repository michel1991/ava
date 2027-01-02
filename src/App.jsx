import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { store, DEMO } from './lib/store.js'
import { flushErrors, reportError } from './lib/errorReporter.js'
import { ENVIRONMENT, REMITTANCES_ENABLED } from './lib/supabaseClient.js'
import { backend } from './modules/backend/index.js'
import { SessionContext, useCan, useSession } from './modules/access/ui/session.jsx'
import { canHaveTasks } from './modules/tasks/domain/tasks.js'
import { TasksBadge, TasksProvider } from './modules/tasks/ui/TasksProvider.jsx'
import { turnOff } from './modules/notifications/ui/device.js'
import { ErrorBoundary, Loading } from './modules/shared/ui/components.jsx'
import { messageFor } from './modules/shared/ui/messages.js'
import { VERSION } from './version.js'
import Login from './components/Login.jsx'
import Vehicles from './components/Vehicles.jsx'
import VehicleView from './components/VehicleView.jsx'
import NewInspection from './components/NewInspection.jsx'
import InspectionView from './components/InspectionView.jsx'

const ModuleRoutes = lazy(() => import('./modules/routes.jsx'))
const MODULE_AREAS = ['tasks', 'remittances', 'incidents', 'drivers', 'admin']

// Navigation par l'adresse : #/  #/v/<id>  #/v/<id>/nouveau  #/i/<id>, et pour la version 2
// #/tasks  #/remittances[/new|/<id>]  #/incidents[/new|/<id>]  #/drivers  #/admin/<onglet>
// (aucune bibliothèque de routage : le bouton Retour du téléphone fonctionne tel quel).
const parse = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)

export default function App() {
  const [user, setUser] = useState(undefined) // undefined = on vérifie encore
  const [route, setRoute] = useState(parse)

  useEffect(() => {
    store.getUser().then(setUser)
    // Le jeton est renouvelé toutes les heures : ne pas recharger l'écran si la personne est la même.
    const off = store.onAuth((next) => setUser((u) => (u?.id === next?.id && u !== undefined ? u : next)))
    const onHash = () => (setRoute(parse()), scrollTo(0, 0))
    addEventListener('hashchange', onHash)
    return () => (off(), removeEventListener('hashchange', onHash))
  }, [])

  // Session expirée : ce téléphone ne reçoit plus les notifications de la personne déconnectée.
  useEffect(() => void (user === null && turnOff().catch(reportError)), [user])

  if (user === undefined) return null
  if (!user) return <Login />
  return <SignedIn key={user.id} user={user} route={route} />
}

function SignedIn({ user, route }) {
  // undefined = chargement ; null = écrans de la version 1 (fonction désactivée ou base non migrée)
  const [me, setMe] = useState(REMITTANCES_ENABLED ? undefined : null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    if (!REMITTANCES_ENABLED) return
    backend.me().then(
      (next) => (setError(''), setMe((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))),
      (e) => {
        reportError(e)
        if (e.code === 'NOT_INSTALLED') setMe(null)
        else setError(messageFor(e))
      }
    )
  }, [])
  useEffect(() => {
    load()
    flushErrors()
    // Les droits ont pu changer pendant que l'appli était en arrière-plan.
    const onShow = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  return (
    <SessionContext value={me ?? null}>
      <TasksProvider>
        <Shell user={user} route={route} ready={me !== undefined}>
          {me === undefined ? (
            error ? (
              <div className="grid justify-items-start gap-3">
                <p role="alert" className="font-semibold text-alert">{error}</p>
                <button className="btn" onClick={load}>Réessayer</button>
              </div>
            ) : <Loading />
          ) : (
            <ErrorBoundary key={route.join('/')}>
              <Suspense fallback={<Loading />}><Screen user={user} route={route} /></Suspense>
            </ErrorBoundary>
          )}
        </Shell>
      </TasksProvider>
    </SessionContext>
  )
}

function useSections() {
  const me = useSession()
  const can = useCan()
  if (!me) return []
  return [
    ['', 'Véhicules', can('inspection.read')],
    ['tasks', 'À faire', canHaveTasks(me)],
    ['remittances', 'Recettes', can('remittance.read.own') || can('remittance.read.all')],
    ['incidents', 'Incidents', can('incident.report') || can('incident.handle') || can('incident.read.all')],
    ['drivers', 'Chauffeurs', can('driver.manage') || can('driver.manage.all')],
    ['admin', 'Admin', can('access.manage') || can('error.read')],
  ].filter(([, , shown]) => shown)
}

function Screen({ user, route: [a, id, b] }) {
  const me = useSession()
  const sections = useSections()
  if (me && !sections.length) {
    return (
      <p className="card">
        {me.isActive ? 'Votre compte n’a pas encore de rôle. Demandez à l’administrateur de vous en attribuer un.' : 'Votre compte est désactivé. Contactez l’administrateur.'}
      </p>
    )
  }
  if (me && MODULE_AREAS.includes(a)) return <ModuleRoutes area={a} param={id} />
  // Sans accès aux véhicules, l'accueil est la première rubrique autorisée.
  if (me && sections[0][0] !== '') return <ModuleRoutes area={sections[0][0]} />
  if (a === 'v' && id && b === 'nouveau') return <NewInspection vehicleId={id} user={user} />
  if (a === 'v' && id) return <VehicleView id={id} />
  if (a === 'i' && id) return <InspectionView id={id} />
  return <Vehicles />
}

function Shell({ user, route, ready, children }) {
  const me = useSession()
  const sections = useSections()
  const current = MODULE_AREAS.includes(route[0]) ? route[0] : sections[0]?.[0]
  const links = (className) =>
    sections.map(([key, label]) => <a key={key} href={`#/${key}`} aria-current={key === current ? 'page' : undefined} className={className}>{label}{key === 'tasks' && <TasksBadge />}</a>)
  return (
    <>
      <header className="bg-taxi text-neutral-900">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <a href="#/" className="flex min-w-0 flex-1 items-center gap-2 text-lg font-bold min-[360px]:text-2xl whitespace-nowrap" style={{ fontFamily: 'Barlow Condensed' }}>
            <img src="./icon.svg" alt="" className="h-8 w-8 rounded-lg ring-2 ring-neutral-900" />
            Contrôle véhicule
          </a>
          {sections.length > 1 && (
            <nav aria-label="Rubriques" className="hidden gap-1 lg:flex">
              {links('inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-semibold hover:bg-black/10 aria-[current]:bg-neutral-900 aria-[current]:text-taxi')}
            </nav>
          )}
          <span className="hidden max-w-40 truncate text-sm xl:inline">{DEMO && !me ? 'Mode démo' : me?.name || user.email}</span>
          {!DEMO && (
            <button className="btn min-h-11 px-3 text-sm" onClick={() => turnOff().catch(reportError).finally(() => store.signOut())}>
              Déconnexion
            </button>
          )}
        </div>
      </header>
      {DEMO && <DemoBar />}
      {!DEMO && ENVIRONMENT !== 'production' && <p className="bg-neutral-900 px-4 py-1 text-center text-sm text-taxi">Environnement : {ENVIRONMENT}</p>}
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-28 lg:pb-16">{children}</main>
      {/* Six words must fit in 320 px: condensed letters, and a width that follows each word. */}
      {ready && sections.length > 1 && (
        <nav aria-label="Rubriques" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-neutral-300 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden dark:border-neutral-700 dark:bg-neutral-950">
          {links('figure relative flex min-h-14 min-w-0 flex-auto items-center justify-center border-t-4 border-transparent px-0.5 pt-2 text-center text-[0.9rem] min-[360px]:text-base aria-[current]:border-taxi aria-[current]:bg-neutral-100 dark:aria-[current]:bg-neutral-900')}
        </nav>
      )}
      <p className="pb-20 text-center text-xs text-neutral-500 lg:pb-6">Version {VERSION}</p>
    </>
  )
}

function DemoBar() {
  const me = useSession()
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-neutral-900 px-4 py-2 text-sm text-taxi">
      <span>Mode démo : les données restent dans ce navigateur.</span>
      {me && (
        <label className="flex items-center gap-2">Se mettre à la place de
          <select className="min-h-9 rounded-lg bg-neutral-800 px-2 font-semibold" value={me.id} onChange={(e) => backend.switchUser(e.target.value)}>
            {backend.demoUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
      )}
    </div>
  )
}
