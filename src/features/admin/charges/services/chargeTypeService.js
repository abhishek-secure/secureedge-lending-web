import { api } from '../../../../services/apiClient'

/**
 * Charge master: every charge the bank levies. Writes are maker-checker (PENDING until another admin
 * approves in Config approvals). The schedule of charges lists a product's active charges with amounts.
 */
const base = '/admin/charge-types'

/** [{ code, name, description, levyPoint, documentType, freePerYear, manualAllowed, gstDefault, active }] */
export const listChargeTypes = () => api.get(base)
export const getChargeType = (code) => api.get(`${base}/${code}`)
/** Adds (new code) or changes / reactivates (existing code). body: { name, description, levyPoint, documentType, freePerYear, manualAllowed, gstDefault, reason } */
export const requestUpsertChargeType = (code, body) => api.put(`${base}/${code}`, body)
export const requestDeactivateChargeType = (code, reason) => api.delete(`${base}/${code}`, { reason })
/** { productCode, charges: [{ charge_code, name, description, levy_point, document_type, free_per_year, calc_type, value, min_amount, max_amount, gst_applicable }] } */
export const getScheduleOfCharges = (productCode) => api.get(`/products/${productCode}/schedule-of-charges`)

export const CONFIG_TYPE = 'CHARGE_TYPE'
export const CODE_PATTERN = /^[A-Z][A-Z0-9_]{2,29}$/

/** Levied by the system: only name, description and GST default can change; cannot be deactivated (CHT-105). */
export const SYSTEM_CODES = new Set(['PROCESSING_FEE', 'PENAL_CHARGE', 'BOUNCE_CHARGE', 'FORECLOSURE_CHARGE', 'PREPAYMENT_CHARGE'])

/** Levy points an admin can choose (CHT-103). System charges keep their own (sanction, EOD, bounce…). */
export const LEVY_POINTS = [
  { code: 'DISBURSAL', label: 'At disbursal' },
  { code: 'DUE_DATE_CHANGE', label: 'On EMI due-date change' },
  { code: 'DOCUMENT_ISSUE', label: 'On document issue (copies)' },
  { code: 'MANUAL', label: 'Manual (raised by staff)' },
]
const SYSTEM_LEVY = {
  SANCTION: 'At sanction (processing fee)', EOD_OVERDUE: 'First overdue day (EOD)', NACH_BOUNCE: 'On mandate bounce',
  FORECLOSURE: 'On foreclosure', PREPAYMENT: 'On part-prepayment',
}
export const levyLabel = (code) => LEVY_POINTS.find((l) => l.code === code)?.label ?? SYSTEM_LEVY[code] ?? code

/** Documents a DOCUMENT_ISSUE charge can be for; each can have only one active charge (CHT-108). */
export const DOCUMENT_TYPES = [
  { code: 'NOC', label: 'No-objection certificate' },
  { code: 'SOA', label: 'Statement of account' },
  { code: 'INTEREST_CERTIFICATE', label: 'Interest certificate' },
  { code: 'REPAYMENT_SCHEDULE', label: 'Repayment schedule' },
]
export const documentLabel = (code) => DOCUMENT_TYPES.find((d) => d.code === code)?.label ?? code

/* ---------------------------------------------------------------- product charges (maker-checker, type PRODUCT_CHARGE) */

/** All charges of a product version (by product id), active and inactive:
 * [{ id, productCode, chargeCode, calcType, value, minAmount, maxAmount, gstApplicable, active }] */
export const listProductCharges = (productId) => api.get(`/admin/products/${productId}/charges`)
/** Adds, changes or reactivates. body: { calcType, value, minAmount, maxAmount, gstApplicable, reason } */
export const requestUpsertProductCharge = (productId, chargeCode, body) => api.put(`/admin/products/${productId}/charges/${chargeCode}`, body)
export const requestDeactivateProductCharge = (productId, chargeCode, reason) =>
  api.delete(`/admin/products/${productId}/charges/${chargeCode}`, { reason })

export const PRODUCT_CHARGE_TYPE = 'PRODUCT_CHARGE'
export const CALC_TYPES = [{ code: 'FLAT', label: 'Flat amount (₹)' }, { code: 'PERCENT', label: 'Percent of loan amount' }]
