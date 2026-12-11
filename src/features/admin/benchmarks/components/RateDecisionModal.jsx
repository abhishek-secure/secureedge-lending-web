import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatDate } from '../../../../services/format'
import { decideRate, formatRate } from '../services/benchmarkService'

/** Checker confirms APPROVE or REJECT of a pending rate. The API takes no remarks. */
function RateDecisionModal({ decision, current, makerName, onClose, onDecided }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const { rate, action } = decision
  const approve = action === 'APPROVE'

  const confirm = async () => {
    setBusy(true); setError(null)
    try { onDecided(await decideRate(rate.id, action)) } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title={`${approve ? 'Approve' : 'Reject'} ${rate.benchmark} rate`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={approve ? 'primary' : 'danger'} loading={busy} onClick={confirm}>{approve ? 'Approve rate' : 'Reject rate'}</Button></>}>
      <div className="space-y-4 text-[13px]">
        <dl className="grid grid-cols-[140px_1fr] gap-y-2">
          <dt className="text-brand-slate">Benchmark</dt><dd className="font-semibold">{rate.benchmark}</dd>
          <dt className="text-brand-slate">New rate</dt><dd className="font-semibold">{formatRate(rate.rate)}</dd>
          <dt className="text-brand-slate">Effective from</dt><dd>{formatDate(rate.effectiveFrom)}</dd>
          <dt className="text-brand-slate">In force today</dt><dd>{current ? `${formatRate(current.rate)} from ${formatDate(current.effectiveFrom)}` : 'None approved yet'}</dd>
          <dt className="text-brand-slate">Entered by</dt><dd>{makerName}</dd>
          {rate.remarks && <><dt className="text-brand-slate">Remarks</dt><dd className="whitespace-pre-wrap">{rate.remarks}</dd></>}
        </dl>
        {approve
          ? <Alert tone="info">Once approved, ROI resets of floating-rate loans on {rate.benchmark} from {formatDate(rate.effectiveFrom)} use this rate plus the loan&apos;s spread. Check the rate against the published source first.</Alert>
          : <p className="text-brand-slate">The rate will not be used. The admin can enter a corrected rate for the same date afterwards.</p>}
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default RateDecisionModal
