import { useEffect, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { cancelApplication } from '../services/applicationService'
import { getMaster } from '../services/referenceDataService'

/** Cancellation needs a reason code from the master (Blueprint 4.4). */
function CancelApplicationModal({ open, applicationId, onClose, onCancelled }) {
  const [reasons, setReasons] = useState([])
  const [reasonCode, setReasonCode] = useState('')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) getMaster('reason-CANCELLATION').then(setReasons).catch(setError)
  }, [open])

  const remarksRequired = reasonCode === 'OTHER'
  const confirm = async () => {
    setBusy(true); setError(null)
    try {
      onCancelled(await cancelApplication(applicationId, { reasonCode, remarks: remarks.trim() || null }))
      onClose()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} title="Cancel application" onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Keep application</Button>
        <Button variant="danger" loading={busy} disabled={!reasonCode || (remarksRequired && !remarks.trim())} onClick={confirm}>Cancel application</Button></>}>
      <p className="mb-4 text-[13px] text-brand-slate">Cancellation is final and recorded in the audit trail.</p>
      <div className="space-y-4">
        <FormField label="Reason" name="reasonCode" as="select" required options={reasons} value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} />
        <FormField label="Remarks" name="remarks" required={remarksRequired}>
          <textarea id="f-remarks" rows={3} maxLength={500} className="se-input h-auto py-2" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </FormField>
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default CancelApplicationModal
