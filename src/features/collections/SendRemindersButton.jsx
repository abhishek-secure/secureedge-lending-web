import { Send } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { dispatchReminders } from './collectionService'

/**
 * Collection manager: send the due reminder / collection messages now instead of waiting for the
 * automatic run (every 5 minutes). The backend keeps the 08:00-19:00 window, frequency caps and pauses.
 */
function SendRemindersButton({ onResult }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const send = async () => {
    setBusy(true); setError(null)
    try {
      const { sent } = await dispatchReminders()
      setOpen(false)
      onResult(sent > 0 ? `${sent} ${sent === 1 ? 'message' : 'messages'} sent.`
        : 'Nothing was due to send right now (or it is outside 08:00–19:00).')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="secondary" icon={Send} onClick={() => { setError(null); setOpen(true) }}>Send reminders now</Button>
      <Modal open={open} title="Send reminders now?" onClose={() => setOpen(false)} busy={busy}
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button icon={Send} loading={busy} onClick={send}>Send now</Button>
        </>}>
        <div className="space-y-3 text-[13px]">
          <p>This sends every reminder and collection message that is due right now (SMS, WhatsApp, e-mail, calls),
            for all customers in scope.</p>
          <p className="text-brand-dim">The system already does this automatically every 5 minutes. Messages still follow the
            rules: only 08:00–19:00, within each customer&apos;s frequency limits, and not for paused or disputed accounts.</p>
          <Alert error={error} />
        </div>
      </Modal>
    </>
  )
}

export default SendRemindersButton
