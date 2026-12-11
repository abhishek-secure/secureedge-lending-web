import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate, formatDateTime, humanize } from '../../../../services/format'
import { listCkyc, OTP_PATTERN, requestCkycDownload, applyCkycAddress, verifyCkycDownload } from '../services/kycService'

const STATUS = {
  FOUND: ['bg-brand-blueSoft text-brand-blue', 'Found – not downloaded'],
  OTP_SENT: ['bg-brand-amberSoft text-[#B7791F]', 'OTP sent'],
  DOWNLOADED: ['bg-brand-greenSoft text-brand-green', 'Downloaded'],
  FAILED: ['bg-brand-redSoft text-brand-redDark', 'Failed'],
  SUPERSEDED: ['bg-brand-bg text-brand-slate', 'Replaced by a newer search'],
}

function Row({ label, children }) {
  return <><dt className="text-brand-slate">{label}</dt><dd>{children || <span className="text-brand-dim">—</span>}</dd></>
}

/**
 * CKYC record of one applicant. The search is the CKYC check (automatic on submission, or Run).
 * Download: customer consent -> the registry sends an OTP to the mobile registered in CKYC -> the officer enters it.
 * Afterwards the record's address can be copied to the customer (permanent, or correspondence as current).
 * `canRun`: download (KYC stage + LOS_KYC:RUN). `canUseAddress`: LOS_KYC:RUN (allowed after the KYC stage too).
 */
function CkycModal({ applicationId, applicant, canRun, canUseAddress, onClose, onSummary }) {
  const list = useAsync(() => listCkyc(applicationId), [applicationId])
  const [consent, setConsent] = useState(false)
  const [otpSentUntil, setOtpSentUntil] = useState(null)
  const [otp, setOtp] = useState('')
  const [result, setResult] = useState(null) // { tone, lines }
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  const records = (list.data ?? []).filter((r) => r.applicantId === applicant.applicantId)
  const record = records.find((r) => r.status !== 'SUPERSEDED') ?? records[0] ?? null
  const otpPending = record?.status === 'OTP_SENT' || Boolean(otpSentUntil)
  const expiresAt = otpSentUntil ?? record?.otpExpiresAt

  const call = async (key, fn) => {
    setBusy(key); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(null) }
  }
  const sendOtp = () => call('otp', async () => {
    setResult(null); setOtp('')
    const r = await requestCkycDownload(applicationId, applicant.applicantId)
    if (r.status === 'OTP_SENT') setOtpSentUntil(r.expiresAt)
    else setResult({ tone: 'error', lines: [r.message ?? 'CKYC registry unavailable', 'Search CKYC again later, or verify the customer manually.'] })
    list.reload()
  })
  const verify = () => call('verify', async () => {
    const { result: r, summary } = await verifyCkycDownload(applicationId, record.recordId, otp)
    onSummary(summary)
    setOtp('')
    const left = r.attemptsLeft != null ? ` ${r.attemptsLeft} attempt${r.attemptsLeft === 1 ? '' : 's'} left.` : ''
    if (r.status === 'DOWNLOADED') { setOtpSentUntil(null); setResult({ tone: 'success', lines: ['CKYC record downloaded and the CKYC number linked to the customer.'] }) }
    else if (r.status === 'DOWNLOADED_REVIEW') { setOtpSentUntil(null); setResult({ tone: 'info', lines: ['Downloaded, but check these points (the CKYC check is set to review):', ...r.messages] }) }
    else if (r.status === 'OTP_INVALID') setResult({ tone: 'error', lines: [`${r.messages?.[0] ?? 'Wrong OTP'}.${left}`] })
    else { setOtpSentUntil(null); setResult({ tone: 'error', lines: r.messages?.length ? r.messages : [humanize(r.status)] }) }
    list.reload()
  })
  const copyAddress = (type) => call(type, async () => {
    const a = await applyCkycAddress(applicationId, record.recordId, type)
    setResult({ tone: 'success', lines: [`Saved as the customer's ${type.toLowerCase()} address (${a.city}, ${a.stateName} – ${a.pincode}).`] })
    list.reload()
  })

  const d = record?.details
  const [cls, label] = STATUS[record?.status] ?? ['bg-brand-bg text-brand-slate', humanize(record?.status)]
  return (
    <Modal open title={`CKYC record · ${applicant.name}`} onClose={onClose} busy={Boolean(busy)} width="max-w-2xl"
      footer={<Button variant="secondary" onClick={onClose} disabled={Boolean(busy)}>Close</Button>}>
      {list.loading && !list.data ? <Loader /> : list.error ? <Alert error={list.error} /> : !record ? (
        <Alert tone="info">No CKYC record for this applicant yet. Run the CKYC search on the KYC panel first (it needs the customer&apos;s PAN).</Alert>
      ) : (
        <div className="space-y-4 text-[13px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${cls}`}>{label}</span>
            <span>CKYC no. <b className="font-mono">{record.maskedCkycNo ?? '—'}</b></span>
            {record.kycDate && <span className="text-brand-slate">KYC date {formatDate(record.kycDate)}</span>}
            <span className="text-brand-dim">Searched {formatDateTime(record.searchedAt)}</span>
          </div>

          {d && (
            <dl className="grid grid-cols-[170px_1fr] gap-y-2 rounded-lg border border-brand-border p-4">
              <Row label="Name">{d.name}</Row>
              <Row label="Father / spouse">{d.fatherOrSpouseName}</Row>
              <Row label="Gender">{d.gender}</Row>
              <Row label="Date of birth">{d.dob && formatDate(d.dob)}</Row>
              <Row label="Permanent address">{d.permanentAddress}</Row>
              <Row label="Correspondence address">{d.correspondenceAddress}</Row>
              <Row label="ID documents">{d.idDocuments?.join(', ')}</Row>
              <Row label="Downloaded">{formatDateTime(record.downloadedAt)}</Row>
            </dl>
          )}

          {record.status === 'DOWNLOADED' && canUseAddress && (
            <div className="rounded-lg border border-brand-border p-4">
              <p className="mb-2 font-semibold">Use the CKYC address for the customer</p>
              <p className="mb-3 text-[12px] text-brand-slate">Copies it to the customer&apos;s address book (the reason is recorded as &quot;Taken from CKYC&quot;). The pincode must be in the pincode master. Not allowed between sanction and disbursal.</p>
              {record.addressAppliedAs && <p className="mb-3 text-[12px] text-brand-green">Already used as the {record.addressAppliedAs.toLowerCase()} address.</p>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={!d?.permanentAddress} loading={busy === 'PERMANENT'} onClick={() => copyAddress('PERMANENT')}>Use permanent address</Button>
                <Button size="sm" variant="secondary" disabled={!d?.correspondenceAddress} loading={busy === 'CURRENT'} onClick={() => copyAddress('CURRENT')}>Use correspondence as current address</Button>
              </div>
            </div>
          )}

          {canRun && (record.status === 'FOUND' || record.status === 'OTP_SENT') && (
            <div className="space-y-3 rounded-lg border border-brand-border p-4">
              <p className="font-semibold">Download the full record</p>
              {!otpPending ? (
                <>
                  <label className="flex items-start gap-2.5 text-[12.5px]">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <span>The customer has agreed to download their CKYC record for this loan. An OTP will be sent to the mobile registered in CKYC.</span>
                  </label>
                  <Button size="sm" disabled={!consent} loading={busy === 'otp'} onClick={sendOtp}>Send OTP</Button>
                </>
              ) : (
                <>
                  <p className="text-[12.5px] text-brand-slate">OTP sent to the mobile registered in CKYC{expiresAt ? `, valid until ${formatDateTime(expiresAt)}` : ''}.</p>
                  <div className="flex flex-wrap items-end gap-3">
                    <FormField label="OTP from the customer" name="ckycOtp" className="w-48" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                      value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
                    <Button size="sm" disabled={!OTP_PATTERN.test(otp)} loading={busy === 'verify'} onClick={verify}>Verify &amp; download</Button>
                    <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={sendOtp}>Resend OTP</Button>
                  </div>
                </>
              )}
            </div>
          )}
          {record.status === 'FAILED' && <Alert>Download failed (wrong OTP too many times or registry error). Re-run the CKYC search on the KYC panel to try again.</Alert>}

          {result && (
            <Alert tone={result.tone}>
              {result.lines.length === 1 ? result.lines[0] : <><p>{result.lines[0]}</p><ul className="mt-1 list-disc pl-5">{result.lines.slice(1).map((l) => <li key={l}>{l}</li>)}</ul></>}
            </Alert>
          )}
          <Alert error={error} />
        </div>
      )}
    </Modal>
  )
}

export default CkycModal
