import { useEffect, useState } from 'react'
import { store, DEMO } from './lib/store.js'
import Login from './components/Login.jsx'
import Vehicles from './components/Vehicles.jsx'
import VehicleView from './components/VehicleView.jsx'
import NewInspection from './components/NewInspection.jsx'
import InspectionView from './components/InspectionView.jsx'

// Navigation par l'adresse : #/  #/v/<id>  #/v/<id>/nouveau  #/i/<id>
// (aucune bibliothèque de routage : le bouton Retour du téléphone fonctionne tel quel).
const parse = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
export const go = (path) => (location.hash = '#/' + path)

export default function App() {
  const [user, setUser] = useState(undefined) // undefined = on vérifie encore
  const [route, setRoute] = useState(parse)

  useEffect(() => {
    store.getUser().then(setUser)
    const off = store.onAuth(setUser)
    const onHash = () => (setRoute(parse()), scrollTo(0, 0))
    addEventListener('hashchange', onHash)
    return () => (off(), removeEventListener('hashchange', onHash))
  }, [])

  if (user === undefined) return null
  if (!user) return <Login />

  const [a, id, b] = route
  let page = <Vehicles />
  if (a === 'v' && id && b === 'nouveau') page = <NewInspection vehicleId={id} user={user} />
  else if (a === 'v' && id) page = <VehicleView id={id} />
  else if (a === 'i' && id) page = <InspectionView id={id} />

  return (
    <>
      <header className="bg-taxi text-neutral-900">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <a href="#/" className="flex flex-1 items-center gap-2 text-2xl font-bold" style={{ fontFamily: 'Barlow Condensed' }}>
            <img src="./icon.svg" alt="" className="h-8 w-8 rounded-lg ring-2 ring-neutral-900" />
            Contrôle véhicule
          </a>
          <span className="hidden text-sm sm:inline">{DEMO ? 'Mode démo' : user.email}</span>
          {!DEMO && (
            <button className="btn min-h-9 px-3 text-sm" onClick={() => store.signOut()}>
              Déconnexion
            </button>
          )}
        </div>
      </header>
      {DEMO && (
        <p className="bg-neutral-900 px-4 py-2 text-center text-sm text-taxi">
          Mode démo : les données restent dans ce navigateur. Branchez Supabase pour les partager (voir le guide).
        </p>
      )}
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-24">{page}</main>
    </>
  )
}
