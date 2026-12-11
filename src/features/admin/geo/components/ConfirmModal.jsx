import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'

/** Yes/no confirmation that runs `action()` and reports its result or error. */
function ConfirmModal({ title, children, confirmLabel, danger, action, onClose, onDone }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async () => {
    setBusy(true); setError(null)
    try { onDone(await action()) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open title={title} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={run}>{confirmLabel}</Button></>}>
      <div className="space-y-4 text-[13px]">{children}<Alert error={error} /></div>
    </Modal>
  )
}

export default ConfirmModal
