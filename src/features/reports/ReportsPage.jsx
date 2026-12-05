import { Download, FileSpreadsheet, Play, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Loader from '../../components/ui/Loader'
import PageHeader from '../../components/ui/PageHeader'
import { useAsync } from '../../hooks/useAsync'
import { formatDateTime, humanize } from '../../services/format'
import { catalogue, downloadFile, myFiles, preview, requestFile } from './reportService'

/** Blueprint 13.2 reports: preview in the browser, or generate a CSV file (async) for download. */
function ReportsPage() {
  const cat = useAsync(() => catalogue(), [])
  const files = useAsync(() => myFiles(), [])
  const [code, setCode] = useState('')
  const [params, setParams] = useState({})
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (cat.loading && !cat.data) return <Loader />
  const selected = cat.data?.find((r) => r.code === code)
  const clean = () => Object.fromEntries(Object.entries(params).filter(([k, v]) => v && selected?.parameters.includes(k)))
  const run = async (k, fn) => { setBusy(k); setError(null); try { await fn() } catch (e) { setError(e) } finally { setBusy(null) } }
  return (
    <>
      <PageHeader title="Reports" subtitle="MIS and regulatory reports - exports are recorded in the audit trail" />
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <FormField label="Report" name="rptCode" as="select" className="sm:col-span-2" value={code}
            onChange={(e) => { setCode(e.target.value); setResult(null) }}
            options={[{ code: '', label: 'Select a report…' }, ...(cat.data ?? []).map((r) => ({ code: r.code, label: `${r.title} · ${r.frequency}` }))]} />
          {selected?.parameters.includes('from') && <FormField label="From" name="rptFrom" type="date" value={params.from ?? ''} onChange={(e) => setParams({ ...params, from: e.target.value })} />}
          {selected?.parameters.includes('to') && <FormField label="To" name="rptTo" type="date" value={params.to ?? ''} onChange={(e) => setParams({ ...params, to: e.target.value })} />}
          {selected?.parameters.includes('asOf') && <FormField label="As of" name="rptAsOf" type="date" value={params.asOf ?? ''} onChange={(e) => setParams({ ...params, asOf: e.target.value })} />}
          {selected?.parameters.includes('username') && <FormField label="Username" name="rptUser" value={params.username ?? ''} onChange={(e) => setParams({ ...params, username: e.target.value })} />}
        </div>
        <div className="mt-3 flex gap-2">
          <Button icon={Play} disabled={!selected} loading={busy === 'p'} onClick={() => run('p', async () => setResult(await preview(code, clean())))}>Preview</Button>
          <Button variant="secondary" icon={FileSpreadsheet} disabled={!selected} loading={busy === 'f'} onClick={() => run('f', async () => {
            await requestFile(code, clean())
            await new Promise((r) => setTimeout(r, 1200))
            files.setData(await myFiles())
          })}>Generate CSV</Button>
        </div>
        {error && <div className="mt-3"><Alert error={error} /></div>}
        <p className="mt-2 text-[11.5px] text-brand-dim">Leave dates empty for the current month / today. Data is limited to your branches.</p>
      </Card>

      {result && (
        <Card title={selected?.title} className="mt-4" bodyClassName="p-0">
          {result.summary && Object.keys(result.summary).length > 0 && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-brand-border px-5 py-3 text-[12.5px]" data-testid="rpt-summary">
              {Object.entries(result.summary).map(([k, v]) => <span key={k}><span className="text-brand-dim">{humanize(k)}:</span> <b>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</b></span>)}
            </div>
          )}
          <div className="max-h-[520px] overflow-auto">
            <table className="se-table w-full" data-testid="rpt-table">
              <thead className="sticky top-0 bg-brand-bg"><tr>{result.headers.map((h) => <th key={h}>{humanize(h)}</th>)}</tr></thead>
              <tbody className="divide-y divide-brand-border">
                {result.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={typeof c === 'number' ? 'text-right' : ''}>{c == null ? '—' : String(c)}</td>)}</tr>)}
                {!result.rows.length && <tr><td colSpan={result.headers.length} className="text-center text-brand-dim">No rows</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title="My files" className="mt-4" bodyClassName="p-0"
        actions={<Button size="sm" variant="ghost" icon={RefreshCw} onClick={async () => files.setData(await myFiles())}>Refresh</Button>}>
        <div className="overflow-x-auto">
          <table className="se-table w-full" data-testid="rpt-files">
            <thead className="bg-brand-bg/60"><tr><th>Report</th><th>Requested</th><th>Status</th><th className="!text-right">Rows</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {(files.data ?? []).map((f) => (
                <tr key={f.id}>
                  <td>{humanize(f.report_code)}{f.system_generated && <span className="ml-1 text-[11px] text-brand-dim">(month-end, system)</span>}</td>
                  <td>{formatDateTime(f.requested_at)}</td><td>{humanize(f.status)}{f.error && ` - ${f.error}`}</td>
                  <td className="text-right">{f.row_count ?? '—'}</td>
                  <td className="text-right">{f.status === 'READY' && <Button size="sm" variant="ghost" icon={Download}
                    onClick={() => downloadFile(f.id, `${f.report_code}-${f.id}.csv`).catch(setError)}>CSV</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

export default ReportsPage
