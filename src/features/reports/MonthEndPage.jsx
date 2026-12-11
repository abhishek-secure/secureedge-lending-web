import { Download, Play, RotateCw } from 'lucide-react'
import { Fragment, useState } from 'react'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import EmptyState from '../../components/ui/EmptyState'
import Loader from '../../components/ui/Loader'
import PageHeader from '../../components/ui/PageHeader'
import { useAuth } from '../../context/AuthContext'
import { useAsync } from '../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../services/format'
import { accrualGl, downloadFile, generateReturn, regulatoryReturns, regulatoryRuns } from './reportService'

const day = (v) => (v ? String(v).slice(0, 10) : null)
/** Last day of the month before today, as yyyy-mm-dd. */
const lastMonthEnd = () => { const d = new Date(); d.setDate(0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const RUN_STYLE = { READY: 'bg-brand-greenSoft text-brand-green', FAILED: 'bg-brand-redSoft text-brand-redDark' }
const runPill = (s) => <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${RUN_STYLE[s] ?? 'bg-brand-amberSoft text-[#B7791F]'}`}>{humanize(s)}</span>

function RunHistory({ code }) {
  const runs = useAsync(() => regulatoryRuns(code), [code])
  if (runs.loading) return <Loader />
  if (runs.error) return <Alert error={runs.error} />
  if (!runs.data.length) return <p className="text-[12.5px] text-brand-dim">Not generated yet.</p>
  return (
    <table className="se-table w-full">
      <thead><tr><th>As of</th><th>Status</th><th className="!text-right">Rows</th><th>Generated</th><th><span className="sr-only">File</span></th></tr></thead>
      <tbody className="divide-y divide-brand-border">
        {runs.data.map((r) => (
          <tr key={r.run_id}>
            <td>{formatDate(day(r.as_of))}</td>
            <td>{runPill(r.status)}{r.error && <p className="mt-1 max-w-[320px] whitespace-normal text-[11.5px] text-brand-redDark">{r.error}</p>}</td>
            <td className="text-right">{r.row_count ?? '—'}</td>
            <td>{formatDateTime(r.created_at)}</td>
            <td className="text-right">{r.document_id && <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(r.request_id, `${code}-${day(r.as_of)}.csv`).catch(() => {})}>File</Button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Regulatory returns: latest run of each, history, and generation for a month-end. */
function ReturnsCard() {
  const list = useAsync(() => regulatoryReturns(), [])
  const [asOf, setAsOf] = useState(lastMonthEnd())
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const generate = async (code, force) => {
    setBusy(code); setError(null); setNotice(null)
    try {
      const r = await generateReturn(code, asOf, force)
      setNotice(`${code} as of ${formatDate(asOf)}: ${humanize(r.status)}${force ? ' (generated again)' : ''}.`)
      setOpen(code); list.reload()
    } catch (e) { setError(e) } finally { setBusy(null) }
  }

  return (
    <Card title="Regulatory returns" bodyClassName="p-0"
      actions={<FormField label="" name="asOf" type="date" className="w-44 [&>label]:hidden" aria-label="Month-end" value={asOf} onChange={(e) => setAsOf(e.target.value)} />}>
      <p className="px-4 pt-3 text-[12.5px] text-brand-slate">Returns are generated automatically at month-end. Pick a month-end above to generate one on demand; it needs an end-of-day portfolio snapshot on or before that date. Files contain customer data: downloads are audited.</p>
      <div className="space-y-2 px-4 pt-3">
        {notice && <Alert tone="success">{notice}</Alert>}
        <Alert error={error} />
      </div>
      {list.loading && !list.data ? <Loader /> : list.error ? <div className="p-4"><Alert error={list.error} /></div> : !list.data.length ? <EmptyState title="No regulatory returns configured" /> : (
        <div className="mt-3 overflow-x-auto">
          <table className="se-table w-full" data-testid="regulatory-returns">
            <thead className="bg-brand-bg/60"><tr><th>Return</th><th>Latest run</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {list.data.map((r) => {
                const lr = r.latestRun
                const sameMonth = lr && day(lr.as_of) === asOf
                return (
                  <Fragment key={r.code}>
                    <tr className={r.active ? '' : 'text-brand-dim'}>
                      <td><p className="font-semibold">{r.title}</p><p className="font-mono text-[11px] text-brand-dim">{r.code}{!r.active && ' · switched off'}</p></td>
                      <td>{lr ? <>{runPill(lr.status)} <span className="ml-1 text-[12.5px]">as of {formatDate(day(lr.as_of))}</span></> : <span className="text-brand-dim">Never run</span>}</td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="ghost" onClick={() => setOpen(open === r.code ? null : r.code)}>{open === r.code ? 'Hide runs' : 'Runs'}</Button>
                          {r.active && <Button size="sm" variant="secondary" icon={sameMonth ? RotateCw : Play} loading={busy === r.code} disabled={!asOf}
                            onClick={() => generate(r.code, sameMonth)}>{sameMonth ? 'Generate again' : 'Generate'}</Button>}
                        </div>
                      </td>
                    </tr>
                    {open === r.code && <tr className="bg-brand-bg/30"><td colSpan={3} className="px-6 py-3"><RunHistory key={`${r.code}-${lr?.run_id}`} code={r.code} /></td></tr>}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

/** What the month-end accrual GL booked, and how much is already reversed (to tie out with the ledger). */
function AccrualCard() {
  const [asOf, setAsOf] = useState(lastMonthEnd())
  const data = useAsync(() => (asOf ? accrualGl(asOf) : Promise.resolve(null)), [asOf])
  const d = data.data
  return (
    <Card title="Month-end interest accrual (GL)" className="mt-5"
      actions={<FormField label="" name="accrualAsOf" type="date" className="w-44 [&>label]:hidden" aria-label="Month-end" value={asOf} onChange={(e) => setAsOf(e.target.value)} />}>
      <p className="mb-4 text-[12.5px] text-brand-slate">Interest earned but not yet due is booked at each month-end (Dr Interest accrued / Cr Interest income) and reversed on the first business day of the next month. NPA loans are not accrued.</p>
      {data.loading && !d ? <Loader /> : data.error ? <Alert error={data.error} /> : d && (
        <div className="grid gap-3 sm:grid-cols-4" data-testid="accrual-gl">
          {[['Loans accrued', d.loans], ['Amount booked', formatInr(d.booked)], ['Loans reversed', d.reversed_loans], ['Amount reversed', formatInr(d.reversed)]].map(([k, v]) => (
            <div key={k} className="se-card px-4 py-3"><p className="text-[11.5px] text-brand-dim">{k}</p><p className="text-[18px] font-bold">{v}</p></div>
          ))}
          {Number(d.loans) === 0 && <p className="sm:col-span-4 text-[12.5px] text-brand-dim">Nothing booked for {formatDate(asOf)}. Accruals are booked only for a month-end processed by end of day.</p>}
        </div>
      )}
    </Card>
  )
}

/** Month-end: regulatory returns (REPORT:REGULATORY) and the accrual GL tie-out (REPORT:MIS). */
function MonthEndPage() {
  const { can } = useAuth()
  return (
    <>
      <PageHeader title="Month-end & returns" subtitle="Regulatory returns and the interest accrual booked at month-end" />
      {can('REPORT:REGULATORY') && <ReturnsCard />}
      {can('REPORT:MIS') && <AccrualCard />}
    </>
  )
}

export default MonthEndPage
