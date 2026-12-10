import { api } from '../../../../services/apiClient'

/**
 * Delegation matrix: who may sanction how much, at which branch level. Writes are maker-checker:
 * each returns a PENDING change request (202) that another admin approves in Config approvals.
 */
const base = '/admin/delegation-matrix'

/** All rules, active and inactive: [{ id, productCode, roleCode, branchType, maxAmount, maxDeviationLevel, rank, active }]. */
export const listRules = () => api.get(base)
/** body: { productCode (null = default), roleCode, branchType, maxAmount, maxDeviationLevel, rank, reason } */
export const requestCreateRule = (body) => api.post(base, body)
/** The product of a rule cannot change (DLG-111). */
export const requestUpdateRule = (id, body) => api.put(`${base}/${id}`, body)
/** Deactivates (never deletes). Reason 5-300 characters. */
export const requestDeactivateRule = (id, reason) => api.delete(`${base}/${id}`, { reason })

export const CONFIG_TYPE = 'DELEGATION'
export const MAX_LEVEL = 3
export const MAX_RANK = 99

/** Scope key of a rule: '' for the default matrix, else the product code. */
export const scopeOf = (r) => r.productCode ?? ''

/**
 * Pending change requests of the delegation matrix by target: { 'id:7': change, new: [changes] }.
 * Update/delete requests use the key "id:<ruleId>"; create requests use "<product|*>|role|branchType".
 */
export function pendingByRule(changes = []) {
  const map = { new: [] }
  for (const c of changes) {
    if (c.configKey?.startsWith('id:')) map[c.configKey] = c
    else map.new.push(c)
  }
  return map
}

/**
 * Same ladder rule as the backend (DLG-107 / DLG-108), so the form can warn before sending:
 * within a scope, one active rule per role + level, unique ranks, and amount / deviation level
 * never fall as the rank rises. Returns an error message or null.
 */
export function ladderProblem(rules, candidate, ownId) {
  const ladder = rules.filter((r) => r.active && scopeOf(r) === (candidate.productCode ?? '') && r.id !== ownId)
  if (ladder.some((r) => r.roleCode === candidate.roleCode && r.branchType === candidate.branchType)) {
    return 'There is already an active rule for this role and branch level in this matrix'
  }
  const all = [...ladder, { ...candidate, id: ownId ?? 'new' }].sort((a, b) => a.rank - b.rank)
  for (let i = 1; i < all.length; i++) {
    const lower = all[i - 1]
    const higher = all[i]
    if (lower.rank === higher.rank) return `Rank ${higher.rank} is already used in this matrix`
    if (Number(higher.maxAmount) < Number(lower.maxAmount) || higher.maxDeviationLevel < lower.maxDeviationLevel) {
      return `Rank ${higher.rank} cannot have a smaller amount or deviation level than rank ${lower.rank}`
    }
  }
  return null
}
