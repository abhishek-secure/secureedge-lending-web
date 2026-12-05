import { api } from '../../services/apiClient'

/** Reports (Blueprint 13.2): catalogue, preview, async CSV, audited download. */
export const catalogue = () => api.get('/reports')
export const preview = (code, params) => api.post(`/reports/${code}/preview`, params)
export const requestFile = (code, params) => api.post(`/reports/${code}/requests`, params)
export const myFiles = () => api.get('/reports/requests')
export const downloadFile = (id, name) => api.download(`/reports/requests/${id}/download`, name)
export const loanDocument = (loanId, type, query = '') => api.download(`/lms/loan-accounts/${loanId}/documents/${type}${query}`, `${type}.pdf`)
