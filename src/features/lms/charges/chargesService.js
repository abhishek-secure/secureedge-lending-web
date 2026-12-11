import { api } from '../../../services/apiClient'

/**
 * LMS charges, waivers, manual charges and document copies on one loan. Waivers and manual charges are
 * maker-checker: the requester can never decide their own request (WVR-105 / CHG-105). Lists come back as
 * raw table rows (snake_case); they are normalised here.
 */
const base = (id) => `/lms/loan-accounts/${id}`
const num = (v) => (v === null || v === undefined ? null : Number(v))
const day = (v) => (v ? String(v).slice(0, 10) : null)

const toCharge = (r) => ({
  id: r.id, code: r.charge_code, leviedOn: day(r.levied_on), amount: num(r.amount), gst: num(r.gst), paid: num(r.paid),
  waived: num(r.waived), outstanding: num(r.outstanding), status: r.status,
})
const toWaiver = (r) => ({
  id: r.id, chargeId: r.charge_id, code: r.charge_code, amount: num(r.amount), gstPart: num(r.gst_part), reason: r.reason,
  status: r.status, requestedBy: r.requested_by, requestedAt: r.requested_at, decidedBy: r.decided_by, decidedAt: r.decided_at,
  remarks: r.decision_remarks, valueDate: day(r.value_date),
})
const toRequest = (r) => ({
  id: r.id, code: r.charge_code, baseAmount: num(r.base_amount), amount: num(r.amount), gst: num(r.gst), reason: r.reason,
  status: r.status, requestedBy: r.requested_by, requestedAt: r.requested_at, decidedBy: r.decided_by, decidedAt: r.decided_at,
  remarks: r.decision_remarks, chargeId: r.charge_id,
})
const toIssue = (r) => ({
  id: r.id, documentType: r.document_type, financialYear: r.financial_year, copyNo: r.copy_no, free: r.free,
  chargeCode: r.charge_code, chargeId: r.charge_id, fee: num(r.fee_amount), collectAtCounter: r.collect_at_counter,
  remarks: r.remarks, issuedBy: r.issued_by, issuedOn: day(r.issued_on), freePerYear: r.freePerYear ?? null,
})

// ------------------------------------------------------------------ charges and waivers
export const listCharges = (id) => api.get(`${base(id)}/charges`).then((rows) => rows.map(toCharge))
export const listWaivers = (id) => api.get(`${base(id)}/waivers`).then((rows) => rows.map(toWaiver))
/** amount null = waive the whole outstanding. reason 10-500. */
export const requestWaiver = (id, chargeId, amount, reason) => api.post(`${base(id)}/waivers`, { chargeId, amount, reason }).then(toWaiver)
export const decideWaiver = (id, waiverId, action, remarks) =>
  api.post(`${base(id)}/waivers/${waiverId}/decision`, { action, remarks: remarks || null }).then(toWaiver)

// ------------------------------------------------------------------ manual charges
/** [{ chargeCode, name, calcType, amount, gst, needsBaseAmount }] */
export const availableCharges = (id) => api.get(`${base(id)}/charge-requests/available`)
export const listChargeRequests = (id) => api.get(`${base(id)}/charge-requests`).then((rows) => rows.map(toRequest))
/** baseAmount only for a PERCENT charge. reason 10-500. */
export const requestCharge = (id, chargeCode, baseAmount, reason) =>
  api.post(`${base(id)}/charge-requests`, { chargeCode, baseAmount: baseAmount ?? null, reason }).then(toRequest)
export const decideChargeRequest = (id, requestId, action, remarks) =>
  api.post(`${base(id)}/charge-requests/${requestId}/decision`, { action, remarks: remarks || null }).then(toRequest)

// ------------------------------------------------------------------ document copies
export const listDocumentIssues = (id) => api.get(`${base(id)}/document-issues`).then((rows) => rows.map(toIssue))
/** NOC only for a closed loan (DOC-102). Free within the yearly quota, then charged. */
export const issueDocument = (id, documentType, remarks) =>
  api.post(`${base(id)}/document-issues`, { documentType, remarks: remarks || null }).then(toIssue)

export const ISSUE_DOCUMENTS = [
  { code: 'SOA', label: 'Statement of account' },
  { code: 'INTEREST_CERTIFICATE', label: 'Interest certificate' },
  { code: 'REPAYMENT_SCHEDULE', label: 'Repayment schedule' },
  { code: 'NOC', label: 'No-objection certificate (closed loans)' },
]
export const documentLabel = (code) => ISSUE_DOCUMENTS.find((d) => d.code === code)?.label ?? code

export const REASON = { min: 10, max: 500 }
export const SERVICED = ['ACTIVE', 'OVERDUE', 'NPA', 'RESTRUCTURED']
export const REQUEST_STYLE = {
  REQUESTED: 'bg-brand-amberSoft text-[#B7791F]',
  APPROVED: 'bg-brand-greenSoft text-brand-green',
  REJECTED: 'bg-brand-bg text-brand-slate',
}
export const REQUEST_LABEL = { REQUESTED: 'Pending approval', APPROVED: 'Approved', REJECTED: 'Rejected' }
