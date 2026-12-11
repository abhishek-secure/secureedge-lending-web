import { CheckCircle2, FileSearch, Fingerprint, Play, RotateCw, ShieldCheck, Upload, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime, humanize } from '../../../../services/format'
import { getMaster } from '../../applications/services/referenceDataService'
import { checkLabel, NEEDS_BANK, OWN_FLOW, stateMeta } from '../constants/checks'
import { completeKyc, decideCheck, getKyc, rejectAtKyc, runCheck } from '../services/kycService'
import AadhaarOtpModal from './AadhaarOtpModal'
import BankDetailsModal from './BankDetailsModal'
import ChequeOcrModal from './ChequeOcrModal'
import CkycModal from './CkycModal'
import ReviewModal from './ReviewModal'

/**
 * KYC stage panel on the application page (LOS stage 2). Buttons follow the `actions` flags from the
 * API; the server enforces permissions, stage and maker-checker again.
 * `onStageChange` is called after Complete / Reject so the page reloads the application.
 */
function KycPanel({ applicationId, onStageChange }) {
  const { can } = useAuth()
  const kyc = useAsync(() => getKyc(applicationId), [applicationId])
  const [flow, setFlow] = useState(null) // { kind: AADHAAR_OTP | CHEQUE_OCR | CKYC, applicant }
  const [bankTarget, setBankTarget] = useState(null)
  const [reviewTarget, setReviewTarget] = useState(null)
  const [dialog, setDialog] = useState(null) // 'complete' | 'reject'
  const [running, setRunning] = useState(null)
  const [error, setError] = useState(null)
  const [polls, setPolls] = useState(0)

  const { data, reload } = kyc
  // Right after submission PAN checks run in the background: poll briefly until they appear.
  const autoRunning = data?.kycStage && data.applicants.some((a) => a.checks.some((c) => c.checkType === 'PAN' && c.state === 'NOT_RUN'))
  useEffect(() => {
    if (!autoRunning || polls >= 10) return undefined
    const t = setTimeout(() => { setPolls((p) => p + 1); reload() }, 1500)
    return () => clearTimeout(t)
  }, [autoRunning, polls, reload])

  if (kyc.loading && !data) return <Card title="KYC & verification"><Loader /></Card>
  if (kyc.error) return <Card title="KYC & verification"><Alert error={kyc.error} /></Card>

  /** Runs an API call that returns the refreshed summary. Errors propagate to the caller (dialogs show their own). */
  const act = async (fn, key) => {
    setRunning(key); setError(null)
    try {
      kyc.setData(await fn())
    } finally {
      setRunning(null)
    }
  }
  const run = (applicant, check) => {
    if (NEEDS_BANK.has(check.checkType)) { setBankTarget({ applicant, check }); return }
    act(() => runCheck(applicationId, check.checkType, { applicantId: applicant.applicantId }),
      `${applicant.applicantId}-${check.checkType}`).catch(setError)
  }

  const { actions } = data
  /** OTP / upload flows hand back the refreshed summary (null = reload it). */
  const refresh = (summary) => (summary ? kyc.setData(summary) : reload())
  return (
    <Card title={<span className="flex items-center gap-2"><ShieldCheck size={18} className="text-brand-red" />KYC &amp; verification</span>}
      actions={data.kycStage && <>
        {actions.canReject && <Button size="sm" variant="danger" icon={XCircle} onClick={() => setDialog('reject')}>Reject application</Button>}
        {actions.canComplete
          ? <Button size="sm" icon={CheckCircle2} onClick={() => setDialog('complete')}>Complete KYC</Button>
          : <span className="text-[12px] text-brand-dim">{data.allRequiredPassed ? '' : 'Complete all required checks to continue'}</span>}
      </>}
      bodyClassName="p-0">
      {autoRunning && <div className="border-b border-brand-border px-5 py-2.5 text-[12.5px] text-brand-blue">Automatic PAN checks are running…</div>}
      {error && <div className="px-5 pt-4"><Alert error={error} /></div>}
      {!data.kycStage && <p className="px-5 pt-4 text-[12.5px] text-brand-dim">Read-only: the application is {humanize(data.applicationStatus).toLowerCase()}.</p>}

      {data.applicants.map((a) => (
        <section key={a.applicantId} className="border-b border-brand-border px-5 py-4 last:border-b-0">
          <h3 className="mb-3 text-[13.5px] font-semibold">{a.name} <span className="font-normal text-brand-dim">· {humanize(a.role)}</span></h3>
          <ul className="space-y-2">
            {a.checks.map((c) => {
              const meta = stateMeta(c.state)
              const l = c.latest
              const key = `${a.applicantId}-${c.checkType}`
              return (
                <li key={c.checkType} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-brand-border px-3.5 py-2.5"
                  data-testid={`kyc-${a.role}-${c.checkType}`}>
                  <div className="min-w-[210px] flex-1">
                    <p className="text-[13px] font-semibold">
                      {checkLabel(c.checkType).label}
                      <span className={`ml-2 rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${c.required ? 'bg-brand-blueSoft text-brand-blue' : 'bg-brand-bg text-brand-dim'}`}>
                        {c.required ? 'Required' : 'Optional'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-brand-dim">
                      {l ? <>
                        {l.nameReturned && <>Name at source: <b className="text-brand-ink">{l.nameReturned}</b></>}
                        {l.matchScore != null && <> · match {l.matchScore}/100</>}
                        {l.accountMasked && <> · <span className="font-mono">{l.accountMasked}</span> {l.ifsc}</>}
                        {l.message && <> · {l.message}</>}
                        <> · {l.runBy ? 'manual' : 'automatic'} {formatDateTime(l.at)}{c.attempts > 1 && ` · attempt ${c.attempts}`}</>
                        {l.decision && <> · <b>{humanize(l.decision)}</b> by {l.decidedByName}: “{l.decisionRemarks}”</>}
                      </> : checkLabel(c.checkType).hint}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${meta.cls}`}>{meta.label}</span>
                  <div className="flex gap-2">
                    {actions.canDecide && l?.overridable && (
                      <Button size="sm" variant="blue" onClick={() => setReviewTarget({ applicant: a, check: c })}>Review</Button>
                    )}
                    {c.checkType === 'CKYC' && l && (
                      <Button size="sm" variant="ghost" icon={FileSearch} onClick={() => setFlow({ kind: 'CKYC', applicant: a })}>CKYC record</Button>
                    )}
                    {actions.canRun && c.state !== 'PASSED' && c.checkType === 'AADHAAR_OTP' && (
                      <Button size="sm" variant="secondary" icon={Fingerprint} onClick={() => setFlow({ kind: 'AADHAAR_OTP', applicant: a })}>{l ? 'Verify again' : 'Verify with OTP'}</Button>
                    )}
                    {actions.canRun && c.state !== 'PASSED' && c.checkType === 'CHEQUE_OCR' && (
                      <Button size="sm" variant="secondary" icon={Upload} onClick={() => setFlow({ kind: 'CHEQUE_OCR', applicant: a })}>{l ? 'Upload again' : 'Upload cheque'}</Button>
                    )}
                    {actions.canRun && c.state !== 'PASSED' && !OWN_FLOW.has(c.checkType) && (
                      <Button size="sm" variant="secondary" icon={l ? RotateCw : Play} loading={running === key} onClick={() => run(a, c)}>
                        {l ? 'Re-run' : 'Run'}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {flow?.kind === 'AADHAAR_OTP' && <AadhaarOtpModal applicationId={applicationId} applicant={flow.applicant} onClose={() => setFlow(null)} onSummary={refresh} />}
      {flow?.kind === 'CHEQUE_OCR' && <ChequeOcrModal applicationId={applicationId} applicant={flow.applicant} onClose={() => setFlow(null)} onSummary={refresh} />}
      {flow?.kind === 'CKYC' && <CkycModal applicationId={applicationId} applicant={flow.applicant} canRun={data.kycStage && actions.canRun}
        canUseAddress={can('LOS_KYC:RUN')} onClose={() => setFlow(null)} onSummary={refresh} />}
      <BankDetailsModal open={Boolean(bankTarget)} checkType={bankTarget?.check.checkType} applicantName={bankTarget?.applicant.name}
        onClose={() => setBankTarget(null)}
        onSubmit={(body) => act(() => runCheck(applicationId, bankTarget.check.checkType, { applicantId: bankTarget.applicant.applicantId, ...body }),
          `${bankTarget.applicant.applicantId}-${bankTarget.check.checkType}`)} />
      <ReviewModal open={Boolean(reviewTarget)} target={reviewTarget} onClose={() => setReviewTarget(null)}
        onDecide={(vid, body) => act(() => decideCheck(applicationId, vid, body), 'decide')} />
      <StageDialog kind={dialog} onClose={() => setDialog(null)}
        onConfirm={async (payload) => {
          await act(() => (dialog === 'complete' ? completeKyc(applicationId, payload.remarks) : rejectAtKyc(applicationId, payload)), dialog)
          onStageChange(dialog === 'complete' ? 'KYC completed. The application moved to document collection.' : 'Application rejected.')
        }} />
    </Card>
  )
}

/** Confirmation for Complete KYC (optional remarks) or Reject (reason code required). */
function StageDialog({ kind, onClose, onConfirm }) {
  const [reasons, setReasons] = useState([])
  const [reasonCode, setReasonCode] = useState('')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (kind === 'reject') getMaster('reason-REJECTION').then(setReasons).catch(setError) }, [kind])
  if (!kind) return null
  const reject = kind === 'reject'
  const confirm = async () => {
    setBusy(true); setError(null)
    try {
      await onConfirm(reject ? { reasonCode, remarks: remarks.trim() || null } : { remarks: remarks.trim() || null })
      setRemarks(''); setReasonCode('')
      onClose()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open title={reject ? 'Reject application' : 'Complete KYC'} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Back</Button>
        <Button variant={reject ? 'danger' : 'primary'} loading={busy} disabled={reject && !reasonCode} onClick={confirm}>
          {reject ? 'Reject application' : 'Complete KYC'}</Button></>}>
      <p className="mb-4 text-[13px] text-brand-slate">
        {reject ? 'The application will be closed as rejected. The reason is recorded and used for the customer communication.'
          : 'All required checks have passed. The application moves to KYC Verified and then to document collection.'}
      </p>
      <div className="space-y-4">
        {reject && <FormField label="Rejection reason" name="reasonCode" as="select" required options={reasons} value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} />}
        <FormField label="Remarks" name="stageRemarks">
          <textarea id="f-stageRemarks" rows={3} maxLength={500} className="se-input h-auto py-2" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </FormField>
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default KycPanel
