import { api } from '../../../../services/apiClient'

/** User and role administration APIs (Blueprint 9.1). Every function returns the envelope's `data`. */
const base = '/admin/users'

/** Paged search by username or full name, sorted by username. Returns PageResponse<UserView>. */
export const listUsers = ({ q, page = 0, size = 20 } = {}) => api.get(base, { q: q || undefined, page, size })

export const createUser = (body) => api.post(base, body)
export const updateUser = (id, body) => api.put(`${base}/${id}`, body)

/** All roles with their permission codes: [{ code, name, permissions[] }]. */
export const getRoles = () => api.get('/admin/roles')

/**
 * Temporary password that satisfies the backend complexity policy: 12 characters with upper, lower, digit
 * and symbol. Look-alike characters (0/O, 1/l/I) are left out so it can be read out over the phone.
 */
export function generateTemporaryPassword(length = 12) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#$%&*!?']
  const all = sets.join('')
  const pick = (chars) => chars[crypto.getRandomValues(new Uint32Array(1))[0] % chars.length]
  const chars = [...sets.map(pick), ...Array.from({ length: length - sets.length }, () => pick(all))]
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}
