import { api } from '../../../../services/apiClient'

/** LOS KYC APIs (backend module los.kyc). All return the refreshed KYC summary. */
const base = (id) => `/los/applications/${id}/kyc`

export const getKyc = (id) => api.get(base(id))
export const runCheck = (id, checkType, body) => api.post(`${base(id)}/${checkType}`, body)
export const decideCheck = (id, verificationId, body) => api.post(`${base(id)}/verifications/${verificationId}/decision`, body)
export const completeKyc = (id, remarks) => api.post(`${base(id)}/complete`, { remarks: remarks || null })
export const rejectAtKyc = (id, body) => api.post(`${base(id)}/reject`, body)
