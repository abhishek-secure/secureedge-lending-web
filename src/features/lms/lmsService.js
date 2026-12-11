import { api } from '../../services/apiClient'

/** LMS APIs (Blueprint 9.3). Disbursals and receipts carry an Idempotency-Key (rule 7.4.8). */
const base = '/lms/loan-accounts'

export const searchLoans = (params) => api.get(base, params)
export const getLoan = (id) => api.get(`${base}/${id}`)
export const getSchedule = (id) => api.get(`${base}/${id}/schedule`)
export const getLedger = (id) => api.get(`${base}/${id}/ledger`)
export const getReceipts = (id) => api.get(`${base}/${id}/receipts`)
export const requestDisbursal = (id, body, key) => api.post(`${base}/${id}/disbursals`, body, { headers: { 'Idempotency-Key': key } })
export const postReceipt = (id, body, key) => api.post(`${base}/${id}/receipts`, body, { headers: { 'Idempotency-Key': key } })
export const eodStatus = () => api.get('/admin/eod')
export const runEod = () => api.post('/admin/eod/run')

/** A fresh key per user intent; reuse it for retries of the same intent. */
/** Random UUID v4. Built from crypto.getRandomValues because crypto.randomUUID only exists on HTTPS / localhost. */
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
export const newKey = (prefix) => `${prefix}-${uuid()}`
export const getNach = (id) => api.get(`${base}/${id}/nach`)
export const requestReversal = (id, rid, reason) => api.post(`${base}/${id}/receipts/${rid}/reversal-request`, { reason })
export const approveReversal = (id, rid) => api.post(`${base}/${id}/receipts/${rid}/reversal-approve`)
export const pendingNach = () => api.get('/lms/nach/pending')
export const postNachResponses = (items) => api.post('/lms/nach/responses', { items })
export const assetQuality = () => api.get('/lms/portfolio/asset-quality')
export const foreclosureQuote = (id) => api.post(`${base}/${id}/foreclosure-quote`)
export const foreclose = (id, body, key) => api.post(`${base}/${id}/foreclosure`, body, { headers: { 'Idempotency-Key': key } })
export const prepay = (id, body, key) => api.post(`${base}/${id}/prepayments`, body, { headers: { 'Idempotency-Key': key } })
export const getModifications = (id) => api.get(`${base}/${id}/modifications`)
export const getClosure = (id) => api.get(`${base}/${id}/closure`)
export const downloadNoc = (id) => api.download(`${base}/${id}/noc`, 'NOC.pdf')
export const documentsReleased = (id, remarks) => api.post(`${base}/${id}/closure/documents-released`, { remarks })
export const restructureRequests = (id) => api.get(`${base}/${id}/restructure-requests`)
export const requestRestructure = (id, body) => api.post(`${base}/${id}/restructure-requests`, body)
export const approveRestructure = (id, rid) => api.post(`${base}/${id}/restructure-requests/${rid}/approve`)
export const npaActions = (id) => api.get(`${base}/${id}/npa-actions`)
export const requestNpaAction = (id, body) => api.post(`${base}/${id}/npa-actions`, body)
export const approveNpaAction = (id, rid) => api.post(`${base}/${id}/npa-actions/${rid}/approve`)
export const refundExcess = (id, key) => api.post(`${base}/${id}/refunds`, null, { headers: { 'Idempotency-Key': key } })
/** Refunds of a loan, newest first: [{ id, amount, status (INITIATED|SUCCESS|FAILED), utr, requested_at, completed_at }]. */
export const listRefunds = (id) => api.get(`${base}/${id}/refunds`)
export const reopenDay = (reason) => api.post('/admin/eod/reopen', { reason })
