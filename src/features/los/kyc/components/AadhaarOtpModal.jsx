import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatDateTime } from '../../../../services/format'
import { isValidAadhaar, OTP_PATTERN, requestAadhaarOtp, verifyAadhaarOtp } from '../services/kycService'

const RESULT_TEXT = {
  PASSED: ['success', 'Aadhaar verified: the name matches.'],
  REVIEW: ['info', 'Aadhaar verified, but it needs your review (see the check message).'],
  FAILED: ['error', 'Aadhaar check failed.'],
  VERIFIED: ['success', 'Aadhaar verified.'],
}

/**
 * Aadhaar OTP eKYC: (1) Aadhaar number + customer consent -> UIDAI sends an OTP to the Aadhaar-linked mobile,
 * (2) the officer enters the OTP. Only the vendor reference token is kept; the Aadhaar number is never stored.
 * `onSummary(summary)` refreshes the KYC panel.
 */
function AadhaarOtpModal({ applicationId, applicant, onClose, onSummary }) {
  const [aadhaar, setAadhaar] = useState('')
  const [consent, setConsent] = useState(false)
  const [otpRequest, setOtpRequest] = useState(null) // { otpRequestId, expiresAt }
  const [otp, setOtp] = useState('')
  const [result, setResult] = useState(null) // { tone, text }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const aadhaarOk = isValidAadhaar(aadhaar)
  const call = async (fn) => {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const sendOtp = () => call(async () => {
    setResult(null); setOtp('')
    const r = await requestAadhaarOtp(applicationId, applicant.applicantId, aadhaar)
    if (r.status === 'OTP_SENT') {
      setOtpRequest(r)
      setAadhaar('') // not kept in the browser longer than needed
    } else {
      setResult({ tone: r.status === 'REVIEW' ? 'info' : 'error', done: true,
        text: `${r.message ?? 'OTP could not be sent'}. ${r.status === 'REVIEW' ? 'The check is set to review: verify the customer\'s Aadhaar manually.' : 'The check is marked failed.'}` })
      onSummary(null)
    }
  })

  const verify = () => call(async () => {
    const { result: r, summary } = await verifyAadhaarOtp(applicationId, otpRequest.otpRequestId, otp)
    onSummary(summary)
    setOtp('')
    if (r.status === 'OTP_INVALID') setResult({ tone: 'error', text: `${r.message ?? 'Wrong OTP'}. ${r.attemptsLeft} attempt${r.attemptsLeft === 1 ? '' : 's'} left.` })
    else if (r.status === 'UNAVAILABLE') setResult({ tone: 'error', text: r.message ?? 'Aadhaar service unavailable: try again.' })
    else if (r.status === 'EXPIRED' || r.status === 'LOCKED') { setOtpRequest(null); setResult({ tone: 'error', text: r.message }) }
    else {
      const [tone, text] = RESULT_TEXT[r.status] ?? ['info', `Result: ${r.status}`]
      setResult({ tone, text: r.message ? `${text} ${r.message}` : text, done: true })
    }
  })

  const done = result?.done
  return (
    <Modal open title={`Aadhaar OTP eKYC · ${applicant.name}`} onClose={onClose} busy={busy}
      footer={done ? <Button onClick={onClose}>Close</Button> : <>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        {otpRequest
          ? <Button loading={busy} disabled={!OTP_PATTERN.test(otp)} onClick={verify}>Verify OTP</Button>
          : <Button loading={busy} disabled={!aadhaarOk || !consent} onClick={sendOtp}>Send OTP</Button>}
      </>}>
      <div className="space-y-4">
        {!otpRequest && !done && (
          <>
            <FormField label="Aadhaar number" name="aadhaar" required inputMode="numeric" autoComplete="off" maxLength={12} value={aadhaar}
              onChange={(e) => setAadhaar(e.target.value.replace(/\D/g, ''))}
              error={aadhaar.length === 12 && !aadhaarOk ? 'Not a valid Aadhaar number (check the digits)' : null}
              hint="12 digits, as on the Aadhaar card. Not stored: only UIDAI's reference is kept." />
            <label className="flex items-start gap-2.5 rounded-lg border border-brand-border p-3 text-[12.5px]">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>The customer has agreed to Aadhaar-based authentication for KYC of this loan, and understands an OTP will be sent to their Aadhaar-linked mobile.</span>
            </label>
          </>
        )}
        {otpRequest && !done && (
          <>
            <Alert tone="info">OTP sent to the customer&apos;s Aadhaar-linked mobile. Valid until {formatDateTime(otpRequest.expiresAt)}.</Alert>
            <FormField label="OTP from the customer" name="otp" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} hint="6 digits" />
            <button type="button" className="text-[12.5px] font-semibold text-brand-blue hover:underline" disabled={busy}
              onClick={() => { setOtpRequest(null); setResult(null) }}>Didn&apos;t get it? Start again with the Aadhaar number</button>
          </>
        )}
        {result && <Alert tone={result.tone}>{result.text}</Alert>}
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default AadhaarOtpModal
