import { Fragment, useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Loader from '../../../components/ui/Loader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { useUserNames } from '../../../hooks/useUserNames'
import { formatDate, formatDateTime, humanize } from '../../../services/format'
import { listRecomputes, runRecompute } from './servicingService'

const parse = (s) => { try { return typeof s === 'string' ? JSON.parse(s) : s ?? {} } catch { return {} } }
const show = (v) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const STATUS_STYLE = { DONE: 'bg-brand-greenSoft text-brand-green', UNSUPPORTED: 'bg-brand-amberSoft text-[#B7791F]' }

/** Key/value view of a recompute summary (camelCase keys shown as words). */
function Summary({ data }) {
  const entries = Object.entries(data ?? {}).filter(([k]) => k !== 'fromDate')
  if (!entries.length) return null
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
      {entries.map(([k, v]) => <Fragment key={k}><dt className="text-brand-slate">{humanize(k.replace(/([A-Z])/g, '_$1'))}</dt><dd className="break-all">{show(v)}</dd></Fragment>)}
    </dl>
  )
}

/**
 * Backdated recompute: when a payment or correction is dated in the past, DPD history, accrual, late-payment
 * charges and asset classification are worked out again from that date. Receipts dated back trigger it themselves.
 */
function RecomputeTab({ loan, onChange }) {
  const { can } = useAuth()
  const who = useUserNames()
  const canView = can('LMS_RECOMPUTE:VIEW')
  const canRun = can('LMS_RECOMPUTE:RUN') && ['ACTIVE', 'OVERDUE', 'NPA', 'RESTRUCTURED'].includes(loan.status)
  const list = useAsync(() => (canView ? listRecomputes(loan.id) : Promise.resolve([])), [loan.id, canView])
  const [form, setForm] = useState({ fromDate: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  const ok = form.fromDate && form.reason.trim().length >= 5
  const run = async () => {
    setBusy(true); setError(null); setResult(null)
    try {
      const r = await runRecompute(loan.id, form.fromDate, form.reason.trim())
      setResult(r)
      if (r.status === 'DONE') { setForm({ fromDate: '', reason: '' }); onChange() }
      list.reload()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const fe = error?.fieldErrors?.() ?? {}

  return (
    <div>
      {canRun && (
        <section className="border-b border-brand-border p-4">
          <h3 className="mb-1 text-[13.5px] font-semibold">Recompute from a past date</h3>
          <p className="mb-3 text-[12.5px] text-brand-slate">Works out DPD history, interest accrual, late-payment charges and asset classification again from the date you give (up to 180 days back). Use it after a correction dated in the past.</p>
          <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
            <FormField label="Recompute from" name="fromDate" type="date" required value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} error={fe.fromDate} />
            <FormField label="Reason" name="recomputeReason" required maxLength={300} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}
              error={fe.reason} placeholder="e.g. Cheque cleared on 3rd, posted late" hint={`${form.reason.trim().length}/300 · at least 5 characters`} />
            <div className="mb-5"><Button loading={busy} disabled={!ok} onClick={run}>Recompute</Button></div>
          </div>
          {result && (
            <div className="mt-2"><Alert tone={result.status === 'DONE' ? 'success' : 'info'}>
              {result.status === 'DONE' ? result.message : `Not recomputed: ${result.summary?.blocker ?? result.message}`}
            </Alert></div>
          )}
          {error && !Object.keys(fe).length && <div className="mt-2"><Alert error={error} /></div>}
        </section>
      )}

      {!canView ? <p className="p-4 text-[13px] text-brand-dim">You cannot view recompute runs.</p>
        : list.loading && !list.data ? <Loader /> : list.error ? <div className="p-4"><Alert error={list.error} /></div> : !list.data.length ? (
          <p className="p-4 text-[13px] text-brand-dim">No recompute runs on this loan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="recompute-runs">
              <thead className="bg-brand-bg/60"><tr><th>Run</th><th>From → business date</th><th>Trigger</th><th>Status</th><th>Reason</th><th>Result</th><th>By</th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {list.data.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="text-brand-dim">#{r.id}<p className="text-[11px]">{formatDateTime(r.created_at)}</p></td>
                    <td>{formatDate(String(r.from_date).slice(0, 10))} → {formatDate(String(r.business_date).slice(0, 10))}</td>
                    <td>{humanize(r.trigger_type)}{r.trigger_ref && <p className="font-mono text-[11px] text-brand-dim">{r.trigger_ref}</p>}</td>
                    <td><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATUS_STYLE[r.status] ?? 'bg-brand-bg text-brand-slate'}`}>{humanize(r.status)}</span></td>
                    <td className="!whitespace-normal max-w-[200px] text-[12.5px]">{r.reason || '—'}</td>
                    <td className="!whitespace-normal min-w-[240px]"><Summary data={parse(r.summary)} /></td>
                    <td>{r.requested_by ? who(r.requested_by) : 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  )
}

export default RecomputeTab
