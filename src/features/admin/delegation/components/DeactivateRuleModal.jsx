import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatInr } from '../../../../services/format'
import { requestDeactivateRule } from '../services/delegationService'

/** Request deactivation of a rule (maker-checker). The backend keeps at least one default rule active (DLG-109). */
function DeactivateRuleModal({ rule, onClose, onRequested }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const close = () => { setReason(''); setError(null); onClose() }
  const save = async () => {
    setBusy(true); setError(null)
    try {
      const change = await requestDeactivateRule(rule.id, reason.trim())
      setReason('')
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open={Boolean(rule)} title="Deactivate rule" onClose={close} busy={busy}
      footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
        <Button variant="danger" loading={busy} disabled={reason.trim().length < 5} onClick={save}>Send for approval</Button></>}>
      {rule && (
        <div className="space-y-4">
          <p className="text-[12.5px] text-brand-slate">
            Rank {rule.rank}: <b>{rule.roleCode}</b> @ {rule.branchType}, up to {formatInr(rule.maxAmount, { decimals: false })}.
            Once approved, sanctions are no longer routed to this level. The rule is kept for history.
          </p>
          <FormField label="Reason" name="reason" required hint={`${reason.trim().length}/300 · at least 5 characters`}>
            <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          {error && <Alert error={error} />}
        </div>
      )}
    </Modal>
  )
}

export default DeactivateRuleModal
