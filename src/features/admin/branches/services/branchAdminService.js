import { api } from '../../../../services/apiClient'

/** Branch hierarchy administration (HO -> RO -> BRANCH). Every function returns the envelope's `data`. */
const base = '/admin/branches'

/** All branches, active and inactive: [{ id, code, name, ifsc, type, parentId, active? }]. */
export const listBranches = () => api.get(base)
export const createBranch = (body) => api.post(base, body)
export const updateBranch = (id, body) => api.put(`${base}/${id}`, body)

export const BRANCH_TYPES = [
  { code: 'HO', label: 'Head office' },
  { code: 'RO', label: 'Regional office' },
  { code: 'BRANCH', label: 'Branch' },
]

/** Same rule as the backend (BranchAdminService.ALLOWED_PARENTS): the hierarchy drives data scope. */
export const ALLOWED_PARENT_TYPES = { HO: [], RO: ['HO'], BRANCH: ['RO', 'HO'] }

export const typeLabel = (type) => BRANCH_TYPES.find((t) => t.code === type)?.label ?? type
