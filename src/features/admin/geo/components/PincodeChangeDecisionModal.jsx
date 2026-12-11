import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatDateTime } from '../../../../services/format'
import { approvePincodeChange, rejectPincodeChange, REMARKS_MAX } from '../services/geoMasterService'

/** Checker: approve (applies the flag) or reject a pending negative-area change. Remarks are optional. */
function PincodeChangeDecisionModal({ decision, pincode, requesterName, onClose, onDecided }) {
  const { change, approve } = decision
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const what = change.negativeArea ? 'mark as negative area' : 'clear negative area'

  const confirm = async () => {
    setBusy(true); setError(null)
    try {
      onDecided(await (approve ? approvePincodeChange : rejectPincodeChange)(change.id, remarks.trim()))
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title={`${approve ? 'Approve' : 'Reject'}: ${what} ${change.pincode}`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={approve ? 'primary' : 'danger'} loading={busy} onClick={confirm}>{approve ? 'Approve' : 'Reject'}</Button></>}>
      <div className="space-y-4 text-[13px]">
        <dl className="grid grid-cols-[130px_1fr] gap-y-2">
          <dt className="text-brand-slate">Pincode</dt>
          <dd><b>{change.pincode}</b>{pincode && <> · {pincode.city}, {pincode.district}, {pincode.stateName}</>}</dd>
          <dt className="text-brand-slate">Request</dt><dd className="font-semibold">{change.negativeArea ? 'Mark as negative area' : 'Clear negative area'}</dd>
          <dt className="text-brand-slate">Reason</dt><dd className="whitespace-pre-wrap">{change.reason}</dd>
          <dt className="text-brand-slate">Requested by</dt><dd>{requesterName} · {formatDateTime(change.requestedAt)}</dd>
        </dl>
        {approve && <Alert tone="info">{change.negativeArea
          ? 'From now on, applications whose primary applicant lives in this pincode cannot be created or submitted (drafts included).'
          : 'Applications from this pincode can be created and submitted again.'}</Alert>}
        <FormField label="Remarks" name="remarks" hint={`${remarks.length}/${REMARKS_MAX} · optional`}>
          <textarea id="f-remarks" className="se-input h-auto py-2" rows={2} maxLength={REMARKS_MAX} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </FormField>
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default PincodeChangeDecisionModal
