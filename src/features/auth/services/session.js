/**
 * Session storage for tokens and the signed-in user.
 *
 * sessionStorage (not localStorage) so a session ends when the tab closes and is not shared
 * across tabs. Access tokens live 15 minutes; the refresh token rotates on every use.
 */
const KEY = 'se-lending-session'
const listeners = new Set()

export function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) ?? null
  } catch {
    return null
  }
}

export function saveSession(session) {
  sessionStorage.setItem(KEY, JSON.stringify(session))
  listeners.forEach((fn) => fn(session))
}

export function clearSession() {
  sessionStorage.removeItem(KEY)
  listeners.forEach((fn) => fn(null))
}

/** Subscribe to session changes (login, refresh, logout). Returns an unsubscribe function. */
export function onSessionChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Maps the backend SessionResponse to what the UI stores. */
export function toSession(data) {
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresAt: Date.now() + data.expiresIn * 1000,
    user: data.user,
  }
}
