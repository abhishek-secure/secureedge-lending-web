import { api } from '../../services/apiClient'

/** Collections APIs (agents: allocated cases only). */
const base = '/lms/collections'

export const myCases = () => api.get(`${base}/my-cases`)
export const allCases = (params) => api.get(`${base}/cases`, params)
export const getCase = (id) => api.get(`${base}/cases/${id}`)
export const logActivity = (id, body) => api.post(`${base}/cases/${id}/activities`, body)
export const reassignCase = (id, agentId) => api.post(`${base}/cases/${id}/reassign`, { agentId })
export const agents = () => api.get(`${base}/agents`)
export const fieldReceipt = (id, body, key) => api.post(`${base}/cases/${id}/receipts`, body, { headers: { 'Idempotency-Key': key } })
/** Sends due reminder / collection messages now (the backend also does this every 5 minutes). Returns { sent }. */
export const dispatchReminders = () => api.post(`${base}/reminders/dispatch`)
