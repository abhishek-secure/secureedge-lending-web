import { BadgeCheck, Download } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../../services/format'
import { documentsReleased, downloadNoc, getClosure, listRefunds, newKey, refundExcess } from '../lmsService'

const REFUND_STATUS = {
  INITIATED: ['In progress', 'bg-brand-amberSoft text-brand-orange'],
  SUCCESS: ['Paid', 'bg-brand-greenSoft text-brand-green'],
  FAILED: ['Failed', 'bg-brand-redSoft text-brand-redDark'],
}

/** Refund payouts of the loan (sent to CBS in the background), newest first. */
function RefundHistory({ refunds }) {
  if (refunds.loading && !refunds.data) return <Loader />
  if (refunds.error) return <Alert error={refunds.error} />
  if (!refunds.data?.length) return null
  return (
    <div className="pt-2">
      <p className="mb-1.5 font-semibold">Refunds</p>
      <div className="overflow-x-auto rounded-lg border border-brand-border">
        <table className="se-table w-full" data-testid="refunds">
          <thead className="bg-brand-bg/60">
            <tr><th className="!text-right">Amount</th><th>Status</th><th>UTR</th><th>Requested</th><th>Completed</th></tr>
          </thead>
          <tbody className="divide-y divide-brand-border">
            {refunds.data.map((r) => {
              const [label, cls] = REFUND_STATUS[r.status] ?? [humanize(r.status), 'bg-brand-bg text-brand-slate']
              return (
                <tr key={r.id}>
                  <td className="text-right font-semibold">{formatInr(r.amount)}</td>
                  <td><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${cls}`}>{label}</span></td>
                  <td className="font-mono">{r.utr ?? '—'}</td>
                  <td>{formatDateTime(r.requested_at)}</td>
                  <td>{formatDateTime(r.completed_at)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Closure, NOC and the 30-day document-release obligation (RBI 2023). */
function ClosurePanel({ loanId }) {
  const { can } = useAuth()
  const c = useAsync(() => getClosure(loanId), [loanId])
  const refunds = useAsync(() => listRefunds(loanId), [loanId])
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  if (c.loading && !c.data) return <Loader />
  if (!c.data?.closed) return null
  const d = c.data
  return (
    <Card title={<span className="flex items-center gap-2"><BadgeCheck size={18} className="text-brand-green" />Closed</span>}>
      <div className="space-y-2 text-[12.5px]" data-testid="closure">
        <p>{humanize(d.reason)} on <b>{formatDate(d.closed_on)}</b>{Number(d.excess_refund) > 0 && <> · excess to refund {formatInr(d.excess_refund)}</>}</p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadNoc(loanId).catch(setError)}>Download NOC</Button>
          {Number(d.excess_refund) > 0 && can('LMS_REFUND:CREATE') && (
            <Button size="sm" loading={busy} onClick={async () => {
              setBusy(true); setError(null)
              try {
                const key = newKey('RFD')
                await refundExcess(loanId, key)
                for (let i = 0; i < 10; i++) {
                  await new Promise((r) => setTimeout(r, 1500))
                  const fresh = await getClosure(loanId)
                  if (Number(fresh.excess_refund) === 0) { c.setData(fresh); break }
                }
              } catch (e) { setError(e) } finally { setBusy(false); refunds.reload() }
            }}>Refund {formatInr(d.excess_refund)}</Button>)}
        </div>
        <p>Original documents: {d.documents_released_on
          ? <b className="text-brand-green">released {formatDate(d.documents_released_on)}</b>
          : <>release by <b>{formatDate(d.documents_release_due)}</b></>}
          {d.releaseDelayDays > 0 && <span className="ml-1 font-semibold text-brand-redDark">· {d.releaseDelayDays} days late, compensation {formatInr(d.compensationDue)}</span>}</p>
        {!d.documents_released_on && can('LMS_CLOSURE:DOCS') && (
          <div className="flex items-end gap-2">
            <FormField label="How were they returned?" name="relRemarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            <Button size="sm" loading={busy} disabled={remarks.trim().length < 5} onClick={async () => {
              setBusy(true); setError(null)
              try { c.setData(await documentsReleased(loanId, remarks.trim())) } catch (e) { setError(e) } finally { setBusy(false) }
            }}>Mark documents released</Button>
          </div>
        )}
        <RefundHistory refunds={refunds} />
        {error && <Alert error={error} />}
      </div>
    </Card>
  )
}

export default ClosurePanel
