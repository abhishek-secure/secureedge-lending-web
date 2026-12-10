import { api } from '../../../../services/apiClient'

/**
 * Audit trail (Blueprint 9.1). The API needs a record type; the record id is optional. Newest first.
 * Returns PageResponse<{ id, entityType, entityId, action, oldValue, newValue, userId, username, ip, traceId, at }>;
 * oldValue / newValue are JSON strings (or null).
 */
export const searchAudit = ({ entityType, entityId, page = 0, size = 20 }) =>
  api.get('/audit', { entityType, entityId: entityId || undefined, page, size })

/** Record types written by the backend (audit.record(...) calls), grouped for the dropdown. */
export const ENTITY_GROUPS = [
  { group: 'Administration', types: [
    ['SEC_USER', 'Users'], ['MST_BRANCH', 'Branches'], ['CFG_LOAN_PRODUCT', 'Loan products'],
    ['CFG_POLICY_RULE', 'Policy rules'], ['AI_CONFIG', 'AI settings'], ['REPORT', 'Reports'], ['EOD', 'End of day'],
  ] },
  { group: 'Loan origination', types: [
    ['LOS_APPLICATION', 'Loan applications'], ['LOS_KYC', 'KYC'], ['LOS_UNDERWRITING', 'Underwriting'],
    ['LOS_CREDIT', 'Credit assessment'], ['LOS_SANCTION', 'Sanction'], ['LOS_DOCUMENTATION', 'Documentation'],
    ['LOS_PREDISBURSAL', 'Pre-disbursal'], ['DOC_DOCUMENT', 'Documents'],
  ] },
  { group: 'Loan management', types: [
    ['LMS_LOAN', 'Loan accounts'], ['LMS_DISBURSAL', 'Disbursals'], ['LMS_RECEIPT', 'Receipts'],
    ['LMS_CHARGE', 'Charges'], ['LMS_REFUND', 'Refunds'], ['LMS_NACH', 'NACH'], ['LMS_NPA', 'NPA actions'],
    ['LMS_CLOSURE', 'Closures'], ['LMS_COLLECTION', 'Collection cases'], ['LMS_SERVICING', 'Servicing requests'],
  ] },
  { group: 'Communication', types: [
    ['COM_JOURNEY_STEP', 'Journey steps'], ['COM_SCRIPT', 'Scripts'], ['COM_PAUSE', 'Communication pauses'],
    ['COM_PREFERENCE', 'Customer preferences'], ['COM_FREQUENCY_CAP', 'Frequency caps'],
  ] },
]

export const entityLabel = (type) =>
  ENTITY_GROUPS.flatMap((g) => g.types).find(([code]) => code === type)?.[1] ?? type

const parse = (json) => {
  if (json == null || json === '') return null
  try { return JSON.parse(json) } catch { return json }
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Field-by-field changes between old and new values: [{ field, before, after, kind }] where kind is
 * 'added' | 'removed' | 'changed'. Unchanged fields are left out. When a value is not a JSON object
 * (plain text or a list), the whole value is one row with field null.
 */
export function diffValues(oldJson, newJson) {
  const before = parse(oldJson)
  const after = parse(newJson)
  if (before == null && after == null) return []
  if (!isObject(before ?? {}) || !isObject(after ?? {})) {
    return same(before, after) ? [] : [{ field: null, before, after, kind: before == null ? 'added' : after == null ? 'removed' : 'changed' }]
  }
  const b = before ?? {}
  const a = after ?? {}
  return [...new Set([...Object.keys(b), ...Object.keys(a)])]
    .filter((k) => !same(b[k], a[k]))
    .map((k) => ({ field: k, before: b[k], after: a[k], kind: !(k in b) ? 'added' : !(k in a) ? 'removed' : 'changed' }))
}

/** Short text of a value for the table. */
export const showValue = (v) => {
  if (v === undefined || v === null || v === '') return '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}
