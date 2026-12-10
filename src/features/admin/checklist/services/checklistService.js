import { api } from '../../../../services/apiClient'

/**
 * Document checklist per product. The all-product defaults apply unless the product has its own row for the
 * same applicant role + document (an override). Writes are maker-checker (type DOC_CHECKLIST).
 */
const base = (productId) => `/admin/products/${productId}/checklist`

/** { productCode, items: [own rows incl. inactive], defaults: [all-product rows] }; row: { id, productCode, applicantRole, docType, mandatory, sortOrder, active } */
export const getChecklist = (productId) => api.get(base(productId))
/** Adds, changes or reactivates the product's row. body: { mandatory, sortOrder, reason } */
export const requestUpsertItem = (productId, role, docType, body) => api.put(`${base(productId)}/${role}/${docType}`, body)
/** Deactivates the product's row; the default for that role + document applies again. */
export const requestDeactivateItem = (productId, role, docType, reason) => api.delete(`${base(productId)}/${role}/${docType}`, { reason })

export const CONFIG_TYPE = 'DOC_CHECKLIST'
export const MAX_SORT = 999
export const APPLICANT_ROLES = [
  { code: 'PRIMARY', label: 'Primary applicant' },
  { code: 'CO_APPLICANT', label: 'Co-applicant' },
  { code: 'GUARANTOR', label: 'Guarantor' },
]

/**
 * The checklist a product's applications get, per role: defaults overridden by the product's active rows.
 * Each line: { role, docType, mandatory, sortOrder, source: 'DEFAULT' | 'PRODUCT' | 'OVERRIDE', own, base }.
 * Inactive own rows are returned separately (the default, if any, applies instead).
 */
export function effectiveChecklist(checklist) {
  const key = (r) => `${r.applicantRole}|${r.docType}`
  const defaults = new Map((checklist?.defaults ?? []).filter((d) => d.active !== false).map((d) => [key(d), d]))
  const own = checklist?.items ?? []
  const lines = new Map()
  for (const d of defaults.values()) lines.set(key(d), { ...d, source: 'DEFAULT', own: null, base: d })
  for (const o of own.filter((r) => r.active)) {
    const base = defaults.get(key(o)) ?? null
    lines.set(key(o), { ...o, source: base ? 'OVERRIDE' : 'PRODUCT', own: o, base })
  }
  const byRole = Object.fromEntries(APPLICANT_ROLES.map((r) => [r.code, []]))
  for (const l of lines.values()) (byRole[l.applicantRole] ??= []).push(l)
  for (const list of Object.values(byRole)) list.sort((a, b) => a.sortOrder - b.sortOrder || a.docType.localeCompare(b.docType))
  return { byRole, inactive: own.filter((r) => !r.active) }
}
