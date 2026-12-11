import { api } from '../../services/apiClient'

/** Reports (Blueprint 13.2): catalogue, preview, async CSV, audited download. */
export const catalogue = () => api.get('/reports')
export const preview = (code, params) => api.post(`/reports/${code}/preview`, params)
export const requestFile = (code, params) => api.post(`/reports/${code}/requests`, params)
export const myFiles = () => api.get('/reports/requests')
export const downloadFile = (id, name) => api.download(`/reports/requests/${id}/download`, name)
export const loanDocument = (loanId, type, query = '') => api.download(`/lms/loan-accounts/${loanId}/documents/${type}${query}`, `${type}.pdf`)

// ------------------------------------------------------------------ regulatory returns (REPORT:REGULATORY)
/** [{ code, title, reportCode, active, latestRun }] ; run = { run_id, as_of, request_id, status, row_count, document_id, error, created_at } */
export const regulatoryReturns = () => api.get('/lms/regulatory-returns')
export const regulatoryRuns = (code) => api.get(`/lms/regulatory-returns/${code}/runs`)
/** asOf = month-end (yyyy-mm-dd, not after the business date); force regenerates an existing run */
export const generateReturn = (code, asOf, force) =>
  api.post(`/lms/regulatory-returns/${code}/generate`, null, { params: { asOf, force: force || undefined } })

// ------------------------------------------------------------------ month-end accrual GL (REPORT:MIS)
/** -> { loans, booked, reversed_loans, reversed } for that month-end */
export const accrualGl = (asOf) => api.get('/lms/month-end/accrual-gl', { asOf })
