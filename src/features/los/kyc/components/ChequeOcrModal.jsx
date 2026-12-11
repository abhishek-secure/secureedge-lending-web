import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { CHEQUE_MAX_BYTES, CHEQUE_TYPES, runChequeOcr } from '../services/kycService'

/**
 * Upload a cancelled cheque (JPEG / PNG / PDF, up to 5 MB). Verify Edge reads the account number, IFSC and name;
 * the image itself is not stored. The result appears on the KYC check.
 */
function ChequeOcrModal({ applicationId, applicant, onClose, onSummary }) {
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const problem = !file ? null
    : !CHEQUE_TYPES.includes(file.type) ? 'Choose a JPEG, PNG or PDF file'
      : file.size > CHEQUE_MAX_BYTES ? 'The file is larger than 5 MB'
        : file.size === 0 ? 'The file is empty' : null

  const upload = async () => {
    setBusy(true); setError(null)
    try {
      onSummary(await runChequeOcr(applicationId, applicant.applicantId, file))
      onClose()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title={`Cancelled cheque · ${applicant.name}`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!file || Boolean(problem)} onClick={upload}>Read cheque</Button></>}>
      <div className="space-y-4">
        <p className="text-[13px] text-brand-slate">The account number, IFSC and account holder&apos;s name are read from the cheque and matched with the applicant. The image is not stored.</p>
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-semibold">Cheque image <span className="text-brand-red">*</span></span>
          <input type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" className="se-input h-auto py-2"
            onChange={(e) => { setError(null); setFile(e.target.files?.[0] ?? null) }} />
          <span className="mt-1 block text-[11.5px] text-brand-dim">JPEG, PNG or PDF, up to 5 MB. Make sure the account number and IFSC are clearly visible.</span>
        </label>
        {problem && <Alert>{problem}</Alert>}
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default ChequeOcrModal
