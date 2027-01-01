import { useCallback, useEffect, useRef, useState } from 'react'
import { reportError } from '../../../lib/errorReporter.js'
import { messageFor } from './messages.js'

/**
 * Loads data for a screen. `data` is undefined while loading.
 * @template D
 * @param {() => Promise<D>} load
 * @param {any[]} deps
 * @returns {{ data?: D, error?: string, reload: () => Promise<void> }}
 */
export function useLoad(load, deps) {
  const [state, setState] = useState(/** @type {{ data?: D, error?: string }} */ ({}))
  const latest = useRef(0)
  const reload = useCallback(() => {
    const turn = ++latest.current // an older, slower answer must not replace a newer one
    return load().then(
      (data) => turn === latest.current && setState({ data }),
      (error) => {
        reportError(error)
        if (turn === latest.current) setState((s) => ({ ...s, error: messageFor(error) }))
      }
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    setState({})
    reload()
    return () => void latest.current++
  }, [reload])
  return { ...state, reload }
}

/** Runs one action at a time and turns its failure into a message. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(false)
  const run = async (action) => {
    if (running.current) return false // double tap
    running.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      return true
    } catch (e) {
      reportError(e)
      setError(messageFor(e))
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, error, run, setError }
}
