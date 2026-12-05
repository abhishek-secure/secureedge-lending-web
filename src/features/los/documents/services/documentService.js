import { api } from '../../../../services/apiClient'

/** LOS document APIs (backend module los.documents). All except download return the refreshed summary. */
const base = (id) => `/los/applications/${id}/documents`

export const MAX_BYTES = 10 * 1024 * 1024
export const ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'

export const getDocuments = (id) => api.get(base(id))

export function uploadDocument(id, { applicantId, docType, file }, onProgress) {
  const form = new FormData()
  form.append('file', file)
  form.append('applicantId', applicantId)
  form.append('docType', docType)
  return api.upload(base(id), form, onProgress)
}

export const reviewDocument = (id, docId, body) => api.post(`${base(id)}/${docId}/verify`, body)
export const completeDocuments = (id, remarks) => api.post(`${base(id)}/complete`, { remarks: remarks || null })
export const downloadDocument = (id, docId, name) => api.download(`${base(id)}/${docId}/download`, name)
