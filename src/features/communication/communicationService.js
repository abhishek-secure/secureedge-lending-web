import { api } from '../../services/apiClient'

/** Communication layer (Blueprint 16.4 - 16.7): loan timeline, preferences, pauses; journeys and scripts (admin). */
export const loanCommunication = (loanId) => api.get(`/lms/loan-accounts/${loanId}/communication`)
export const updatePreferences = (loanId, change) => api.put(`/lms/loan-accounts/${loanId}/communication/preferences`, change)
export const pauseCommunication = (loanId, body) => api.post(`/lms/loan-accounts/${loanId}/communication/pauses`, body)
export const resolvePause = (loanId, pauseId, resolution) =>
  api.post(`/lms/loan-accounts/${loanId}/communication/pauses/${pauseId}/resolve`, { resolution })
export const dispatchMessages = () => api.post('/communication/dispatch')

export const journeys = () => api.get('/admin/communication/journeys')
export const addStep = (step) => api.post('/admin/communication/journeys/steps', step)
export const updateStep = (id, change) => api.patch(`/admin/communication/journeys/steps/${id}`, change)
export const updateCap = (channel, perDay, perWeek) => api.put(`/admin/communication/frequency-caps/${channel}`, { perDay, perWeek })
export const scripts = () => api.get('/admin/communication/scripts')
export const submitScript = (body) => api.post('/admin/communication/scripts', body)
export const approveScript = (id) => api.post(`/admin/communication/scripts/${id}/approve`)
export const rejectScript = (id, reason) => api.post(`/admin/communication/scripts/${id}/reject`, { reason })

const CHANNELS = { SMS: 'SMS', WHATSAPP: 'WhatsApp', EMAIL: 'E-mail', PUSH: 'Push', VOICE_BOT: 'Voice bot', HUMAN_CALL: 'Tele-caller' }
export const channelLabel = (c) => CHANNELS[c] ?? c
