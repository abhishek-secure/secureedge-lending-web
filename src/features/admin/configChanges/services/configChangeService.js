import { api } from '../../../../services/apiClient'

/**
 * Central maker-checker for admin configuration (delegation matrix, scorecards, charges, checklists,
 * legal clauses). A change is saved as PENDING and goes live only when another admin approves it.
 */
const base = '/admin/config-changes'

/** status: PENDING | APPROVED | REJECTED | CANCELLED (all when omitted); type: a CONFIG_TYPES code. */
export const listConfigChanges = ({ status, type } = {}) => api.get(base, { status: status || undefined, type: type || undefined })
export const getConfigChange = (id) => api.get(`${base}/${id}`)
/** Applies the change. The requester cannot approve their own change (CFG-103). Remarks optional. */
export const approveConfigChange = (id, remarks) => api.post(`${base}/${id}/approve`, { remarks: remarks || null })
/** Rejects (another admin) or withdraws (the requester -> CANCELLED). Remarks 5-300 characters. */
export const rejectConfigChange = (id, remarks) => api.post(`${base}/${id}/reject`, { remarks })

export const CONFIG_TYPES = [
  { code: 'DELEGATION', label: 'Delegation matrix' },
  { code: 'SCORECARD', label: 'Scorecard' },
  { code: 'CHARGE_TYPE', label: 'Charge type' },
  { code: 'PRODUCT_CHARGE', label: 'Product charge' },
  { code: 'DOC_CHECKLIST', label: 'Document checklist' },
  { code: 'LEGAL_CLAUSE', label: 'Legal clause' },
]
export const configTypeLabel = (code) => CONFIG_TYPES.find((t) => t.code === code)?.label ?? code

export const STATUSES = [
  { code: 'PENDING', label: 'Pending' },
  { code: 'APPROVED', label: 'Approved' },
  { code: 'REJECTED', label: 'Rejected' },
  { code: 'CANCELLED', label: 'Withdrawn' },
  { code: 'ALL', label: 'All' },
]

export const STATUS_STYLE = {
  PENDING: 'bg-brand-amberSoft text-[#B7791F]',
  APPROVED: 'bg-brand-greenSoft text-brand-green',
  REJECTED: 'bg-brand-redSoft text-brand-redDark',
  CANCELLED: 'bg-brand-bg text-brand-slate',
}

export const ACTION_STYLE = {
  CREATE: ['New', 'bg-brand-greenSoft text-brand-green'],
  UPDATE: ['Change', 'bg-brand-blueSoft text-brand-blue'],
  DELETE: ['Deactivate', 'bg-brand-redSoft text-brand-redDark'],
}

export const TEXT_MIN = 5
export const TEXT_MAX = 300
