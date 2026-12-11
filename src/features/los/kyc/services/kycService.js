import { api } from '../../../../services/apiClient'

/** LOS KYC APIs (backend module los.kyc). All return the refreshed KYC summary. */
const base = (id) => `/los/applications/${id}/kyc`

export const getKyc = (id) => api.get(base(id))
export const runCheck = (id, checkType, body) => api.post(`${base(id)}/${checkType}`, body)
export const decideCheck = (id, verificationId, body) => api.post(`${base(id)}/verifications/${verificationId}/decision`, body)
export const completeKyc = (id, remarks) => api.post(`${base(id)}/complete`, { remarks: remarks || null })
export const rejectAtKyc = (id, body) => api.post(`${base(id)}/reject`, body)

// ------------------------------------------------------------------ Aadhaar OTP eKYC (two steps, needs consent)

/** -> { status OTP_SENT | FAILED | REVIEW, otpRequestId, expiresAt, message }. The Aadhaar number is not stored. */
export const requestAadhaarOtp = (id, applicantId, aadhaarNumber) =>
  api.post(`${base(id)}/aadhaar-otp/request`, { applicantId, aadhaarNumber, consent: true })
/** -> { result: { status, attemptsLeft, verificationId, message }, summary } */
export const verifyAadhaarOtp = (id, otpRequestId, otp) => api.post(`${base(id)}/aadhaar-otp/verify`, { otpRequestId, otp })

// ------------------------------------------------------------------ cheque OCR (image is read, not stored)

export const CHEQUE_MAX_BYTES = 5 * 1024 * 1024
export const CHEQUE_TYPES = ['image/jpeg', 'image/png', 'application/pdf']
/** -> refreshed KYC summary */
export const runChequeOcr = (id, applicantId, file) => {
  const form = new FormData()
  form.append('applicantId', String(applicantId))
  form.append('file', file)
  return api.upload(`${base(id)}/cheque-ocr`, form)
}

// ------------------------------------------------------------------ CKYC download (search = the CKYC check)

/** [{ recordId, applicantId, status FOUND|OTP_SENT|DOWNLOADED|FAILED|SUPERSEDED, maskedCkycNo, kycDate, searchedAt, otpExpiresAt, downloadedAt, details, addressAppliedAs }] */
export const listCkyc = (id) => api.get(`${base(id)}/ckyc`)
export const getCkyc = (id, recordId) => api.get(`${base(id)}/ckyc/${recordId}`)
/** -> { status OTP_SENT | UNAVAILABLE, recordId, expiresAt, message } */
export const requestCkycDownload = (id, applicantId) => api.post(`${base(id)}/ckyc/download/request`, { applicantId, consent: true })
/** -> { result: { status DOWNLOADED|DOWNLOADED_REVIEW|OTP_INVALID|LOCKED|EXPIRED|UNAVAILABLE, attemptsLeft, messages, record }, summary } */
export const verifyCkycDownload = (id, recordId, otp) => api.post(`${base(id)}/ckyc/download/verify`, { recordId, otp })
/** type PERMANENT (from the record's permanent address) or CURRENT (from its correspondence address) */
export const applyCkycAddress = (id, recordId, type) => api.post(`${base(id)}/ckyc/${recordId}/use-address`, { type })

export const OTP_PATTERN = /^[0-9]{6}$/

/** Verhoeff checksum, as UIDAI (and the backend) use to validate an Aadhaar number. */
const D = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
const P = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]]
export const isValidAadhaar = (n) => {
  if (!/^[2-9][0-9]{11}$/.test(n)) return false
  let c = 0
  n.split('').reverse().forEach((ch, i) => { c = D[c][P[i % 8][Number(ch)]] })
  return c === 0
}
