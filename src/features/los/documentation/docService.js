import { api } from '../../../services/apiClient'

/** Stage 7 (documentation) and stage 8 (pre-disbursal) APIs. */
const base = (id) => `/los/applications/${id}`

export const getDocumentation = (id) => api.get(`${base(id)}/kfs`)
export const markKfsShown = (id) => api.post(`${base(id)}/kfs/shown`)
export const sendKfsOtp = (id) => api.post(`${base(id)}/kfs/otp`)
export const acceptKfs = (id, otp) => api.post(`${base(id)}/kfs/accept`, { otp })
export const regenerateDocs = (id) => api.post(`${base(id)}/documentation/generate`)
export const initiateEsign = (id) => api.post(`${base(id)}/esign/initiate`)
export const registerMandate = (id, body) => api.post(`${base(id)}/mandate`, body)
/** Customer's language for documents and SMS: { language: 'en' | 'hi', explicit, updatedAt, remarks }. */
export const getLanguage = (id) => api.get(`${base(id)}/language`)
/** Allowed until the KFS is accepted; an un-accepted KFS is regenerated in the new language. */
export const setLanguage = (id, language, remarks) => api.put(`${base(id)}/language`, { language, remarks: remarks || null })
export const downloadDoc = (id, docId, name) => api.download(`${base(id)}/documents/${docId}/download`, name)

/** Mock eSign provider only: plays the ASP's signed callback (dev/local). */
export async function simulateEsign(txn) {
  const body = JSON.stringify({ transactionId: txn, status: 'SUCCESS',
    signedPdfBase64: btoa('%PDF-1.4\n% signed by mock ASP\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n') })
  const { signature } = await api.post('/dev/esign/sign-callback', body, { headers: { 'Content-Type': 'text/plain' } })
  return api.post('/los/esign/callback', body, { headers: { 'X-Signature': signature, 'Content-Type': 'application/json' } })
}

export const getPreDisbursal = (id) => api.get(`${base(id)}/pre-disbursal`)
export const clearCondition = (id, cid, remarks) => api.post(`${base(id)}/conditions/${cid}/clear`, { remarks })
export const markReady = (id) => api.post(`${base(id)}/ready-for-disbursal`)
