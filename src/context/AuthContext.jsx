import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { getSession, onSessionChange } from '../features/auth/services/session'

const AuthContext = createContext(null)

/** Provides the signed-in user and permission checks to the whole app. */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(getSession)

  useEffect(() => onSessionChange(setSession), [])

  const value = useMemo(() => {
    const permissions = new Set(session?.user?.permissions ?? [])
    return {
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.accessToken),
      /** UI-only check to hide buttons/menus. The server enforces every permission again. */
      can: (...anyOf) => anyOf.some((p) => permissions.has(p)),
    }
  }, [session])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
