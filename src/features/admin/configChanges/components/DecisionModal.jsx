import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { approveConfigChange, configTypeLabel, rejectConfigChange, TEXT_MAX, TEXT_MIN } from '../services/configChangeService'

const KINDS = {
  approve: { title: 'Approve change', button: 'Approve', variant: 'primary', remarksRequired: false,
    note: 'The change goes live as soon as you approve it.' },
  reject: { title: 'Reject change', button: 'Reject', variant: 'danger', remarksRequired: true,
    note: 'The change is not applied. The requester sees your remarks.' },
  withdraw: { title: 'Withdraw my request', button: 'Withdraw', variant: 'danger', remarksRequired: true,
    note: 'Your request is cancelled and nothing changes.' },
}

/** Approve / reject (another admin) or withdraw (the requester) a pending change. */
function DecisionModal({ change, kind, onClose, onDone }) {
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const k = KINDS[kind] ?? KINDS.approve
  const len = remarks.trim().length
  const remarksOk = k.remarksRequired ? len >= TEXT_MIN : true

  const close = () => { setRemarks(''); setError(null); onClose() }
  const save = async () => {
    setBusy(true); setError(null)
    try {
      const r = kind === 'approve' ? await approveConfigChange(change.id, remarks.trim()) : await rejectConfigChange(change.id, remarks.trim())
      close()
      onDone(r, kind === 'approve' ? 'Change approved and applied.' : kind === 'reject' ? 'Change rejected.' : 'Request withdrawn.')
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open={Boolean(change && kind)} title={k.title} onClose={close} busy={busy}
      footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
        <Button variant={k.variant} loading={busy} disabled={!remarksOk} onClick={save}>{k.button}</Button></>}>
      {change && (
        <div className="space-y-4">
          <p className="text-[12.5px] text-brand-slate">
            <b>{configTypeLabel(change.configType)}</b> · <span className="font-mono">{change.configKey}</span>. {k.note}
          </p>
          <FormField label={k.remarksRequired ? 'Remarks' : 'Remarks (optional)'} name="remarks" required={k.remarksRequired}
            error={error?.fieldErrors?.().remarks} hint={`${len}/${TEXT_MAX}${k.remarksRequired ? ` · at least ${TEXT_MIN} characters` : ''}`}>
            <textarea id="f-remarks" className="se-input h-auto py-2" rows={3} maxLength={TEXT_MAX} value={remarks}
              onChange={(e) => setRemarks(e.target.value)} />
          </FormField>
          {error && !error.errors?.length && <Alert error={error} />}
        </div>
      )}
    </Modal>
  )
}

export default DecisionModal
