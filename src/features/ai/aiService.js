import { api } from '../../services/apiClient'

/** AI layer (Blueprint 16): switches (maker-checker), kill switch, monitoring, results and human feedback. */
export const aiFeatures = () => api.get('/admin/ai/features')
export const aiPendingChanges = () => api.get('/admin/ai/changes')
export const requestAiChange = (code, change, reason) => api.post(`/admin/ai/features/${code}/changes`, { change, reason })
export const approveAiChange = (id) => api.post(`/admin/ai/changes/${id}/approve`)
export const setKillSwitch = (on, reason) => api.post('/admin/ai/kill-switch', { on, reason })
export const aiMonitoring = () => api.get('/admin/ai/monitoring')
export const aiResults = (entityType, entityId) => api.get('/ai/inferences', { params: { entityType, entityId } })
export const aiFeedback = (id, body) => api.post(`/ai/inferences/${id}/feedback`, body)
