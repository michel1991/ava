import { backend } from '../../backend/index.js'
import { ErrorText } from '../../shared/ui/components.jsx'
import { useAction, useLoad } from '../../shared/ui/hooks.js'
import { deviceState, turnOff, turnOn } from './device.js'

const HELP = {
  off: 'Soyez prévenu sur cet appareil quand une recette ou un incident vous attend.',
  blocked: 'Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur ou du téléphone, puis rouvrez l’application.',
  install: 'Sur iPhone et iPad, ajoutez d’abord l’application à l’écran d’accueil : bouton Partager, puis « Sur l’écran d’accueil ». Ouvrez-la ensuite depuis son icône pour activer les notifications (iOS 16.4 ou plus récent).',
  unavailable: 'Cet appareil ou ce navigateur ne peut pas recevoir de notifications. Tout le reste fonctionne.',
}

/** Shows nothing when the server has no keys, or while it does not answer. */
export default function NotificationCard() {
  const { data, reload } = useLoad(async () => {
    const { publicKey } = await backend.push.key()
    return publicKey && { publicKey, device: await deviceState() }
  }, [])
  const { busy, error, run } = useAction()
  if (!data) return null
  const change = (action) => run(async () => (await action(), await reload()))
  if (data.device === 'on') {
    return (
      <div className="grid gap-2">
        <p className="muted flex flex-wrap items-center gap-x-3">Notifications activées sur cet appareil.
          <button className="min-h-11 font-semibold underline" disabled={busy} onClick={() => change(turnOff)}>Désactiver</button>
        </p>
        <ErrorText>{error}</ErrorText>
      </div>
    )
  }
  return (
    <div className="card grid gap-3">
      <p>{HELP[data.device]}</p>
      {data.device === 'off' && <button className="btn btn-main justify-self-start" disabled={busy} onClick={() => change(() => turnOn(data.publicKey))}>Activer les notifications</button>}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
