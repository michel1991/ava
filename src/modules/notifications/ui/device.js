import { backend } from '../../backend/index.js'

// The subscription of this device. It belongs to the browser: signing out must remove it (shared phones).

const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const isInstalled = () => matchMedia('(display-mode: standalone)').matches

// No HTTPS, or a certificate the phone does not trust: there is no service worker, and the app works without.
const registration = () => navigator.serviceWorker?.getRegistration().catch(() => undefined)
const current = async () => (await registration())?.pushManager?.getSubscription()

const save = (subscription) => {
  const { endpoint, keys } = subscription.toJSON()
  return backend.push.subscribe({ endpoint, ...keys })
}

/** @returns {Promise<'on'|'off'|'blocked'|'install'|'unavailable'>} */
export async function deviceState() {
  if (isApple() && !isInstalled()) return 'install'
  if (!(await registration())?.pushManager || !('Notification' in globalThis)) return 'unavailable'
  if (Notification.permission === 'denied') return 'blocked'
  const subscription = await current()
  if (!subscription) return 'off'
  await save(subscription) // the server may have forgotten it
  return 'on'
}

/** Must be called by a tap: browsers refuse the question otherwise. */
export async function turnOn(publicKey) {
  if ((await Notification.requestPermission()) !== 'granted') return
  await save(await (await registration()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }))
}

/** Without network, or already signed out: the device forgets anyway, and the server learns it at its next attempt. */
export async function turnOff() {
  const subscription = await current()
  if (!subscription) return
  const told = backend.push.unsubscribe({ endpoint: subscription.endpoint }).catch(() => {})
  await Promise.race([told, new Promise((done) => setTimeout(done, 3000))])
  await subscription.unsubscribe()
}
