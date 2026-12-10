import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { TEXT_MAX, TEXT_MIN } from '../services/configChangeService'

/**
 * Asks for a reason and sends a maker-checker request (e.g. deactivate a config row).
 * `send(reason)` returns the change request; `onRequested(change)` runs after it is created.
 */
function ReasonRequestModal({ open, title, children, buttonLabel = 'Send for approval', danger = true, send, onClose, onRequested }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const close = () => { setReason(''); setError(null); onClose() }
  const save = async () => {
    setBusy(true); setError(null)
    try {
      const change = await send(reason.trim())
      setReason('')
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const len = reason.trim().length
  return (
    <Modal open={open} title={title} onClose={close} busy={busy}
      footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={len < TEXT_MIN} onClick={save}>{buttonLabel}</Button></>}>
      <div className="space-y-4">
        {children && <div className="text-[12.5px] text-brand-slate">{children}</div>}
        <FormField label="Reason" name="reason" required hint={`${len}/${TEXT_MAX} · at least ${TEXT_MIN} characters · shown to the approver`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={TEXT_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default ReasonRequestModal
