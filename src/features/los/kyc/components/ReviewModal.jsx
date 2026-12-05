import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { CHECK_LABELS } from '../constants/checks'

/** Officer accepts or rejects a result that needs review. Remarks are mandatory (audit evidence). */
function ReviewModal({ open, target, onClose, onDecide }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  if (!target) return null
  const { check, applicant } = target
  const l = check.latest

  const decide = async (decision) => {
    setBusy(decision); setError(null)
    try {
      await onDecide(l.verificationId, { decision, remarks: remarks.trim() })
      setRemarks('')
      onClose()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal open={open} title={`Review: ${CHECK_LABELS[check.checkType].label}`} onClose={onClose} busy={Boolean(busy)}
      footer={<>
        <Button variant="danger" loading={busy === 'REJECTED'} disabled={remarks.trim().length < 5 || Boolean(busy)} onClick={() => decide('REJECTED')}>Reject result</Button>
        <Button loading={busy === 'ACCEPTED'} disabled={remarks.trim().length < 5 || Boolean(busy)} onClick={() => decide('ACCEPTED')}>Accept result</Button>
      </>}>
      <dl className="mb-4 grid grid-cols-[150px_1fr] gap-y-2 rounded-lg bg-brand-bg p-4 text-[13px]">
        <dt className="text-brand-dim">Applicant</dt><dd className="font-semibold">{applicant.name}</dd>
        <dt className="text-brand-dim">Name at source</dt><dd className="font-semibold">{l.nameReturned ?? '—'}</dd>
        <dt className="text-brand-dim">Match score</dt><dd>{l.matchScore != null ? `${l.matchScore} / 100` : '—'}</dd>
        <dt className="text-brand-dim">Provider result</dt><dd>{l.providerStatus}{l.message ? ` · ${l.message}` : ''}</dd>
        {l.accountMasked && <><dt className="text-brand-dim">Account</dt><dd className="font-mono">{l.accountMasked} · {l.ifsc}</dd></>}
      </dl>
      <p className="mb-3 text-[12.5px] text-brand-slate">
        {l.providerStatus === 'ERROR'
          ? 'The provider was unavailable. Verify manually (original document / bank statement) and record what you checked.'
          : 'Accept only with supporting evidence (e.g. cancelled cheque, marriage certificate). Your decision is audited.'}
      </p>
      <FormField label="Remarks / evidence" name="remarks" required>
        <textarea id="f-remarks" rows={3} maxLength={500} className="se-input h-auto py-2" value={remarks}
          onChange={(e) => setRemarks(e.target.value)} placeholder="At least 5 characters" />
      </FormField>
      <div className="mt-3"><Alert error={error} /></div>
    </Modal>
  )
}

export default ReviewModal
