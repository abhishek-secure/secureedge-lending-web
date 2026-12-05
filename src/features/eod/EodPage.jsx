import { Lock, PlayCircle } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import FormField from '../../components/forms/FormField'
import Loader from '../../components/ui/Loader'
import PageHeader from '../../components/ui/PageHeader'
import { useAsync } from '../../hooks/useAsync'
import { formatDate, formatDateTime } from '../../services/format'
import { eodStatus, reopenDay, runEod } from '../lms/lmsService'

/** End of day (Blueprint 13.1): normally triggered by the bank's scheduler; ops can run and inspect it here. */
function EodPage() {
  const st = useAsync(() => eodStatus(), [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [reason, setReason] = useState('')
  if (st.loading && !st.data) return <Loader />
  return (
    <>
      <PageHeader title="End of day" subtitle={<>Business date <b data-testid="business-date">{formatDate(st.data?.businessDate)}</b></>}
        actions={<Button icon={PlayCircle} loading={busy} onClick={async () => {
          setBusy(true); setError(null)
          try { const r = await runEod(); setResult(r); st.setData(await eodStatus()) } catch (e) { setError(e) } finally { setBusy(false) }
        }}>Run EOD</Button>} />
      {error && <div className="mb-4"><Alert error={error} /></div>}
      {st.data?.locked && (
        <Card className="mb-4" title={<span className="flex items-center gap-2"><Lock size={17} className="text-brand-redDark" />Day locked by EOD</span>}>
          <p className="text-[12.5px]" data-testid="day-locked">The pre-check passed and a later job stopped, so receipts, disbursals and other money postings are
            refused and CBS postings are paused. Fix the cause and run EOD again (completed jobs are skipped). Reopen only if the fix itself needs a
            posting - see the EOD failure runbook.</p>
          <div className="mt-3 flex items-end gap-2">
            <FormField label="Reason (audited)" name="reopenReason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button variant="secondary" disabled={reason.trim().length < 10} onClick={async () => {
              setError(null)
              try { await reopenDay(reason.trim()); setReason(''); st.setData(await eodStatus()) } catch (e) { setError(e) }
            }}>Reopen day</Button>
          </div>
        </Card>
      )}
      {result && <div className="mb-4"><Alert tone={result.status === 'COMPLETED' ? 'success' : 'error'}>EOD for {formatDate(result.businessDate)}: {result.status}
        {result.nextBusinessDate && <> — business date is now {formatDate(result.nextBusinessDate)}</>}. {result.jobs.map((j) => `${j.job} ${j.processed}/${j.failed}`).join(' · ')}</Alert></div>}
      <Card title="Recent job runs" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="se-table w-full">
            <thead className="bg-brand-bg/60"><tr><th>Business date</th><th>Job</th><th>Status</th><th className="!text-right">Processed</th><th className="!text-right">Failed</th><th>Ended</th></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {(st.data?.runs ?? []).map((r, i) => (
                <tr key={i}><td>{formatDate(r.business_date)}</td><td>{r.job_name}</td><td>{r.status}</td>
                  <td className="text-right">{r.processed}</td><td className={`text-right ${r.failed ? 'font-semibold text-brand-redDark' : ''}`}>{r.failed}</td><td>{formatDateTime(r.ended_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

export default EodPage
