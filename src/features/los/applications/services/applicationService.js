import { api } from '../../../../services/apiClient'

/** LOS application APIs (Blueprint 9.2). Every function returns the envelope's `data`. */
const base = '/los/applications'

export const searchApplications = ({ status, q, from, to, page = 0, size = 20 } = {}) =>
  api.get(base, { status: status || undefined, q: q || undefined, from: from || undefined, to: to || undefined, page, size })

export const getApplication = (id) => api.get(`${base}/${id}`)
export const createApplication = (body) => api.post(base, body)
export const updateDraft = (id, body) => api.put(`${base}/${id}`, body)
export const addApplicant = (id, body) => api.post(`${base}/${id}/applicants`, body)
export const removeApplicant = (id, applicantId) => api.delete(`${base}/${id}/applicants/${applicantId}`)
export const submitApplication = (id) => api.post(`${base}/${id}/submit`)
export const cancelApplication = (id, body) => api.post(`${base}/${id}/cancel`, body)

export const calculateEmi = (body) => api.post('/los/emi-calculator', body)
