import { api } from '../../../../services/apiClient'

/**
 * Pincode and IFSC masters (backend task 38). Search is open to all staff; maintenance needs
 * ADMIN_MASTERS:MANAGE. Pincode details and IFSCs are saved directly; only the negative-area flag
 * goes through maker-checker (another admin approves; the requester cannot decide, PIN-104).
 */

// ------------------------------------------------------------------ pincodes

/** Up to 50 rows, matching pincode prefix, city or district prefix; `state` = 2-letter code. */
export const searchPincodes = ({ q, state, includeInactive } = {}) =>
  api.get('/masters/pincodes', { q: q?.trim() || undefined, state: state || undefined, includeInactive: includeInactive || undefined })
/** body: { city, district, stateCode, stateName, serviceable, active } (not the negative-area flag) */
export const upsertPincode = (pincode, body) => api.put(`/admin/pincodes/${pincode}`, body)
export const deactivatePincode = (pincode) => api.delete(`/admin/pincodes/${pincode}`)

/** Maker: mark (true) or clear (false) the negative area. reason 5-200. -> PENDING change */
export const requestNegativeArea = (pincode, negativeArea, reason) =>
  api.post(`/admin/pincodes/${pincode}/negative-area`, { negativeArea, reason })
export const pendingPincodeChanges = () => api.get('/admin/pincode-changes')
export const pincodeChangeHistory = (pincode) => api.get(`/admin/pincodes/${pincode}/changes`)
/** Checker. remarks optional, up to 300. */
export const approvePincodeChange = (id, remarks) => api.post(`/admin/pincode-changes/${id}/approve`, { remarks: remarks || null })
export const rejectPincodeChange = (id, remarks) => api.post(`/admin/pincode-changes/${id}/reject`, { remarks: remarks || null })

// ------------------------------------------------------------------ IFSC

/** Active IFSCs only, up to 50. Needs bank (code or name prefix) and/or place (city or branch prefix): IFSC-104. */
export const searchIfsc = ({ bank, place }) => api.get('/masters/ifsc', { bank: bank?.trim() || undefined, place: place?.trim() || undefined })
/** body: { bankName, branchName, address, city, district, stateName, micr, active } */
export const upsertIfsc = (ifsc, body) => api.put(`/admin/ifsc/${ifsc}`, body)
export const deactivateIfsc = (ifsc) => api.delete(`/admin/ifsc/${ifsc}`)

// ------------------------------------------------------------------ rules (same as the backend)

export const PINCODE_RULE = /^[1-9][0-9]{5}$/
export const MICR_RULE = /^[0-9]{9}$/
export const NEGATIVE_REASON = { min: 5, max: 200 }
export const REMARKS_MAX = 300
export const LIMITS = { city: 100, district: 100, stateName: 60, bankName: 120, branchName: 150, address: 300 }
export const MAX_RESULTS = 50

/** States and union territories, with the 2-letter codes the master uses (BR, DL, MH ...). */
export const STATES = [
  ['AN', 'Andaman and Nicobar Islands'], ['AP', 'Andhra Pradesh'], ['AR', 'Arunachal Pradesh'], ['AS', 'Assam'],
  ['BR', 'Bihar'], ['CH', 'Chandigarh'], ['CG', 'Chhattisgarh'], ['DD', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['DL', 'Delhi'], ['GA', 'Goa'], ['GJ', 'Gujarat'], ['HR', 'Haryana'], ['HP', 'Himachal Pradesh'],
  ['JK', 'Jammu and Kashmir'], ['JH', 'Jharkhand'], ['KA', 'Karnataka'], ['KL', 'Kerala'], ['LA', 'Ladakh'],
  ['LD', 'Lakshadweep'], ['MP', 'Madhya Pradesh'], ['MH', 'Maharashtra'], ['MN', 'Manipur'], ['ML', 'Meghalaya'],
  ['MZ', 'Mizoram'], ['NL', 'Nagaland'], ['OD', 'Odisha'], ['PY', 'Puducherry'], ['PB', 'Punjab'], ['RJ', 'Rajasthan'],
  ['SK', 'Sikkim'], ['TN', 'Tamil Nadu'], ['TS', 'Telangana'], ['TR', 'Tripura'], ['UP', 'Uttar Pradesh'],
  ['UK', 'Uttarakhand'], ['WB', 'West Bengal'],
].map(([code, name]) => ({ code, name }))
export const stateName = (code) => STATES.find((s) => s.code === code)?.name ?? null

export const CHANGE_STATUS_STYLE = {
  PENDING: 'bg-brand-amberSoft text-[#B7791F]',
  APPROVED: 'bg-brand-greenSoft text-brand-green',
  REJECTED: 'bg-brand-bg text-brand-slate',
}
