import { api } from '../../../services/apiClient'

/**
 * ROI reset of floating-rate loans (new ROI = approved benchmark rate in force + the loan's spread) and EMI
 * due-date changes (maker-checker; the requester can never decide, SRV-114).
 */
const base = (id) => `/lms/loan-accounts/${id}`
const num = (v) => (v === null || v === undefined ? null : Number(v))
const day = (v) => (v ? String(v).slice(0, 10) : null)

export const OPTIONS = [
  { code: 'CHANGE_EMI', label: 'Keep the tenure, change the EMI' },
  { code: 'CHANGE_TENURE', label: 'Keep the EMI, change the tenure' },
]

/** -> { loanNo, result PREVIEW|NO_CHANGE|RESET, benchmark, benchmarkRate, rateEffectiveFrom, spread, oldRoi, newRoi, option,
 *  principal, oldEmi, newEmi, oldRemainingInstallments, newRemainingInstallments } */
export const previewRoiReset = (id, option) => api.get(`${base(id)}/roi-reset/preview`, { option })
export const applyRoiReset = (id, option) => api.post(`${base(id)}/roi-reset`, { option })
/** Every serviced floating loan on the benchmark in your branch scope -> { benchmark, businessDate, reset, unchanged, failed[] } */
export const runRoiResets = (benchmark, option) => api.post('/lms/roi-resets/run', { benchmark, option })

const toDdc = (r) => ({
  id: r.id, oldEmiDay: r.old_emi_day, newEmiDay: r.new_emi_day, oldNextDue: day(r.old_next_due), newNextDue: day(r.new_next_due),
  shiftDays: r.shift_days, principal: num(r.principal), adjustment: num(r.interest_adjustment), firstInstalment: num(r.first_instalment),
  oldMaturity: day(r.old_maturity), newMaturity: day(r.new_maturity), reason: r.reason, status: r.status,
  requestedBy: r.requested_by, requestedAt: r.requested_at, decidedBy: r.decided_by, decidedAt: r.decided_at,
  remarks: r.decision_remarks, feeChargeIds: r.feeChargeIds ?? [],
})
export const listDueDateChanges = (id) => api.get(`${base(id)}/due-date-change-requests`).then((rows) => rows.map(toDdc))
/** newEmiDay 1-28, reason 10-500 -> the request with its preview */
export const requestDueDateChange = (id, newEmiDay, reason) =>
  api.post(`${base(id)}/due-date-change-requests`, { newEmiDay, reason }).then(toDdc)
export const decideDueDateChange = (id, requestId, action, remarks) =>
  api.post(`${base(id)}/due-date-change-requests/${requestId}/decision`, { action, remarks: remarks || null }).then(toDdc)

// ------------------------------------------------------------------ backdated recompute
/** fromDate before the business date, reason 5-300 -> { runId, status DONE|UNSUPPORTED, message, summary } */
export const runRecompute = (id, fromDate, reason) => api.post(`${base(id)}/recompute`, { fromDate, reason })
/** [{ id, from_date, business_date, trigger_type, trigger_ref, status, reason, summary (JSON text), requested_by, created_at }] */
export const listRecomputes = (id) => api.get(`${base(id)}/recompute`)
