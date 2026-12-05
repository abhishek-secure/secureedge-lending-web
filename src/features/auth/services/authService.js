import { api } from '../../../services/apiClient'
import { clearSession, getSession, saveSession, toSession } from './session'

export async function login(username, password) {
  const data = await api.post('/auth/login', { username, password }, { skipAuth: true })
  const session = toSession(data)
  saveSession(session)
  return session
}

/**
 * Clears the local session FIRST (so the user is logged out even if they close the tab or the
 * network fails), then asks the server to revoke refresh tokens on a best-effort basis.
 */
export async function logout() {
  const token = getSession()?.accessToken
  clearSession()
  if (!token) return
  try {
    await api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    // Server-side revocation failed (offline / token expired). Refresh tokens still expire on their own.
  }
}

export async function changePassword(currentPassword, newPassword) {
  const data = await api.post('/auth/change-password', { currentPassword, newPassword })
  const session = toSession(data)
  saveSession(session)
  return session
}
