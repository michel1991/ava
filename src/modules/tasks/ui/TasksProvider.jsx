import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { reportError } from '../../../lib/errorReporter.js'
import { TASKS_REFRESH_MINUTES } from '../../../lib/supabaseClient.js'
import { useSession } from '../../access/ui/session.jsx'
import { backend } from '../../backend/index.js'
import { messageFor } from '../../shared/ui/messages.js'
import { canHaveTasks } from '../domain/tasks.js'

/** @typedef {ReturnType<typeof import('../domain/tasks.js').tasksFor>} Tasks */
/** `data` is undefined until the first answer. @type {{ data?: Tasks, error?: string, reload: () => any, dismiss: (id: string) => void }} */
const NOTHING = { reload: () => {}, dismiss: () => {} }
const TasksContext = createContext(NOTHING)
export const useTasks = () => useContext(TasksContext)

// "I have seen it" stays on this device.
const storageKey = (userId) => `tasks-dismissed:${userId}`
const readDismissed = (userId) => {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId))) ?? []
  } catch {
    return []
  }
}

/** One source for the menu badge and the page. */
export function TasksProvider({ children }) {
  const me = useSession()
  const [state, setState] = useState(/** @type {{ data?: Tasks, error?: string }} */ ({}))
  const [dismissed, setDismissed] = useState([])
  const latest = useRef(0)
  const failing = useRef(false)

  const reload = useCallback(async () => {
    if (!me || !canHaveTasks(me)) return
    const turn = ++latest.current // an older, slower answer must not replace a newer one
    try {
      const data = await backend.tasks.list(me)
      failing.current = false
      if (turn === latest.current) setState({ data })
    } catch (e) {
      if (!failing.current) reportError(e) // once per breakdown, not at every retry
      failing.current = true
      if (turn === latest.current) setState((s) => ({ ...s, error: messageFor(e) }))
    }
  }, [me])

  // At once when a notification arrives (sw.js), every few minutes for those without, and as soon as the app comes back. After a failure, this is also the retry.
  useEffect(() => {
    setDismissed(me ? readDismissed(me.id) : [])
    const refresh = () => void (document.visibilityState === 'visible' && reload())
    refresh()
    const timer = TASKS_REFRESH_MINUTES ? setInterval(refresh, TASKS_REFRESH_MINUTES * 60_000) : undefined
    document.addEventListener('visibilitychange', refresh)
    addEventListener('online', refresh)
    navigator.serviceWorker?.addEventListener('message', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      removeEventListener('online', refresh)
      navigator.serviceWorker?.removeEventListener('message', refresh)
    }
  }, [me, reload])

  function dismiss(id) {
    const next = [...dismissed.filter((d) => state.data.some((t) => t.id === d)), id]
    setDismissed(next)
    try {
      localStorage.setItem(storageKey(me.id), JSON.stringify(next))
    } catch {
      // Storage full or blocked: hidden until the next start.
    }
  }

  const data = state.data?.filter((t) => !dismissed.includes(t.id))
  return <TasksContext value={{ data, error: state.error, reload, dismiss }}>{children}</TasksContext>
}

/** The number on the menu (in the corner of the tab on a phone), or "!" when nothing could be loaded: no badge would mean "nothing to do". */
export function TasksBadge() {
  const { data, error } = useTasks()
  const label = data?.length || (error && !data ? '!' : '')
  return label && <span className="absolute top-0.5 right-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-alert px-1 text-xs font-bold text-white lg:static">{label}</span>
}
