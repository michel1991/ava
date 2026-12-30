import { createContext, useContext } from 'react'

// `null` = version 1 mode (feature switched off, or database not migrated): no roles, every button shown.
export const SessionContext = createContext(null)
export const useSession = () => useContext(SessionContext)
export const useCan = () => {
  const me = useSession()
  return (permission) => !me || (me.isActive && me.permissions.includes(permission))
}
