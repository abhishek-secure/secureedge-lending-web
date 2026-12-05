import { api } from '../../../../services/apiClient'

/** LOS credit-assessment APIs (backend module los.credit). All return the refreshed summary. */
const base = (id) => `/los/applications/${id}`

export const getCredit = (id) => api.get(`${base(id)}/credit`)
export const recordConsent = (id, body) => api.post(`${base(id)}/credit/consents`, body)
export const pullBureau = (id, applicantId) => api.post(`${base(id)}/bureau-pull`, { applicantId })
export const setObligation = (id, obligationId, body) => api.post(`${base(id)}/credit/obligations/${obligationId}`, body)
export const addCollateral = (id, body) => api.post(`${base(id)}/credit/collaterals`, body)
export const runAssessment = (id) => api.post(`${base(id)}/eligibility`)
/** Returns { status, credit } - status is UNDERWRITING or REJECTED (auto-reject grade). */
export const completeCredit = (id, remarks) => api.post(`${base(id)}/credit/complete`, { remarks: remarks || null })
