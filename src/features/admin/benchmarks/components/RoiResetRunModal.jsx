import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatDate } from '../../../../services/format'
import { OPTIONS, runRoiResets } from '../../../lms/servicing/servicingService'
import { formatRate } from '../services/benchmarkService'

/**
 * Applies the ROI reset to every serviced floating-rate loan on one benchmark within the user's branch scope,
 * using the approved rate in force on the business date. One loan per transaction: failures are listed, others go on.
 */
function RoiResetRunModal({ summary, onClose }) {
  const [option, setOption] = useState('CHANGE_EMI')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  const run = async () => {
    setBusy(true); setError(null)
    try { setResult(await runRoiResets(summary.benchmark, option)) } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title={`Reset loans on ${summary.benchmark}`} onClose={onClose} busy={busy} width="max-w-xl"
      footer={result ? <Button onClick={onClose}>Close</Button> : <>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={run}>Reset all loans</Button></>}>
      <div className="space-y-4 text-[13px]">
        {!result ? (
          <>
            <p>Every active floating-rate loan on <b>{summary.benchmark}</b> in your branches moves to the rate in force on the business date
              {summary.current && <> (<b>{formatRate(summary.current.rate)}</b> since {formatDate(summary.current.effectiveFrom)})</>} plus the loan&apos;s own spread.
              Loans already at that rate are left as they are.</p>
            <div className="space-y-2">
              {OPTIONS.map((o) => (
                <label key={o.code} className="flex items-center gap-2"><input type="radio" className="accent-brand-red" checked={option === o.code} onChange={() => setOption(o.code)} />{o.label}</label>
              ))}
            </div>
            <Alert tone="info">This changes the EMI or tenure of live loans and writes a new schedule for each. Preview a single loan first from its Rate &amp; due date tab.</Alert>
          </>
        ) : (
          <>
            <Alert tone={result.failed.length ? 'info' : 'success'}>
              Business date {formatDate(String(result.businessDate).slice(0, 10))}: <b>{result.reset}</b> loan{result.reset === 1 ? '' : 's'} reset, {result.unchanged} already at the rate, {result.failed.length} failed.
            </Alert>
            {result.failed.length > 0 && (
              <table className="se-table w-full">
                <thead><tr><th>Loan</th><th>Why it failed</th></tr></thead>
                <tbody className="divide-y divide-brand-border">
                  {result.failed.map((f) => <tr key={f.loanId}><td className="font-semibold">{f.loanNo}</td><td className="!whitespace-normal">{f.message} <span className="text-brand-dim">({f.code})</span></td></tr>)}
                </tbody>
              </table>
            )}
          </>
        )}
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default RoiResetRunModal
