import { api } from '../../../services/apiClient'

/** Underwriting (stage 5) and sanction (stage 6) APIs. */
const base = (id) => `/los/applications/${id}`

export const getUnderwriting = (id) => api.get(`${base(id)}/underwriting`)
export const runPolicyCheck = (id) => api.post(`${base(id)}/policy-check`)
export const justifyDeviation = (id, devId, justification) => api.post(`${base(id)}/deviations/${devId}/justification`, { justification })
export const saveAppraisal = (id, body) => api.post(`${base(id)}/appraisal`, body)
export const submitUnderwriting = (id) => api.post(`${base(id)}/underwriting/submit`)
export const decideDeviation = (id, devId, body) => api.post(`${base(id)}/deviations/${devId}/decision`, body)

export const getSanction = (id) => api.get(`${base(id)}/sanction`)
export const sanctionDecision = (id, body) => api.post(`${base(id)}/decision`, body)
export const reviseSanction = (id, body) => api.post(`${base(id)}/sanction/revise`, body)
export const resolveQuery = (id, body) => api.post(`${base(id)}/query/resolve`, body)
export const myTasks = () => api.get('/tasks/my')
