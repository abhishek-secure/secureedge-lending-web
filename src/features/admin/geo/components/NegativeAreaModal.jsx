import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { NEGATIVE_REASON, requestNegativeArea } from '../services/geoMasterService'

/** Maker: ask to mark or clear a pincode as a negative area. Applied only when another admin approves. */
function NegativeAreaModal({ pincode, onClose, onRequested }) {
  const mark = !pincode.negativeArea
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const len = reason.trim().length

  const send = async () => {
    setBusy(true); setError(null)
    try { onRequested(await requestNegativeArea(pincode.pincode, mark, reason.trim())) } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title={`${mark ? 'Mark' : 'Clear'} negative area: ${pincode.pincode}`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={mark ? 'danger' : 'primary'} loading={busy} disabled={len < NEGATIVE_REASON.min} onClick={send}>Send for approval</Button></>}>
      <div className="space-y-4">
        <p className="text-[13px]"><b>{pincode.pincode}</b> · {pincode.city}, {pincode.district}, {pincode.stateName}</p>
        <Alert tone="info">
          {mark
            ? 'Once another admin approves, applications whose primary applicant lives in this pincode cannot be created or submitted (drafts included). Applications already submitted are not affected.'
            : 'Once another admin approves, applications from this pincode can be created and submitted again.'}
        </Alert>
        {!mark && pincode.negativeReason && <p className="text-[12.5px] text-brand-slate">Marked because: {pincode.negativeReason}</p>}
        <FormField label="Reason" name="reason" required error={error?.fieldErrors?.().reason}
          hint={`${len}/${NEGATIVE_REASON.max} · at least ${NEGATIVE_REASON.min} characters · shown to the approver${mark ? ' and kept as the negative-area reason' : ''}`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={3} maxLength={NEGATIVE_REASON.max} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error && !error.fieldErrors?.().reason && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default NegativeAreaModal
