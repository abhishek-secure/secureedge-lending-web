import { Gavel, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../../../services/format'
import { getMaster } from '../../applications/services/referenceDataService'
import { getSanction, resolveQuery, reviseSanction, sanctionDecision } from '../../underwriting/uwService'

const ACTIONS = [
  { code: 'APPROVE', label: 'Approve' }, { code: 'REJECT', label: 'Reject' },
  { code: 'SEND_BACK', label: 'Send back (query)' }, { code: 'RECOMMEND', label: 'Recommend to higher authority' },
]
const STATUS_CLS = { ACTIVE: 'bg-brand-greenSoft text-brand-green', ACCEPTED: 'bg-brand-blueSoft text-brand-blue',
  SUPERSEDED: 'bg-brand-bg text-brand-slate', EXPIRED: 'bg-brand-redSoft text-brand-redDark' }
const levelLabel = (a) => (a ? `${humanize(a.role)} @ ${a.branchType} · up to ${formatInr(a.maxAmount, { decimals: false })} · deviations L${a.maxDeviationLevel}` : 'none')

/** LOS stage 6: sanction decision within delegation, query answer, re-sanction, sanction history. */
function SanctionPanel({ applicationId, onStageChange }) {
  const sn = useAsync(() => getSanction(applicationId), [applicationId])
  const [error, setError] = useState(null)
  if (sn.loading && !sn.data) return <Card title="Sanction"><Loader /></Card>
  if (sn.error) return <Card title="Sanction"><Alert error={sn.error} /></Card>
  const d = sn.data
  const a = d.actions

  return (
    <Card title={<span className="flex items-center gap-2"><Gavel size={18} className="text-brand-red" />Sanction</span>} bodyClassName="p-0">
      {error && <div className="px-5 pt-4"><Alert error={error} /></div>}
      {(d.requiredAuthority || d.myAuthority) && (
        <section className="grid gap-2 px-5 py-4 text-[12.5px] sm:grid-cols-2" data-testid="authorities">
          {d.requiredAuthority && <p><span className="text-brand-dim">Needs:</span> <b>{levelLabel(d.requiredAuthority)}</b>
            {d.approvedDeviationLevel > 0 && <span className="text-brand-dim"> (approved deviations up to L{d.approvedDeviationLevel})</span>}</p>}
          <p><span className="text-brand-dim">Your powers:</span> <b>{levelLabel(d.myAuthority)}</b></p>
        </section>
      )}

      {d.query && (
        <section className="border-t border-brand-border px-5 py-4 text-[12.5px]">
          <p><b>Query:</b> {d.query.query} <span className="text-brand-dim">· {formatDateTime(d.query.raisedAt)}</span></p>
          {d.query.response && <p className="mt-1"><b>Answer:</b> {d.query.response} <span className="text-brand-dim">· sent to {humanize(d.query.target)}</span></p>}
          {a.canResolveQuery && <QueryAnswer onSubmit={async (body) => { await resolveQuery(applicationId, body); onStageChange('Query answered.') }} />}
        </section>
      )}

      {a.canDecide && (
        <section className="border-t border-brand-border px-5 py-4">
          <DecisionForm defaults={d.defaults} onSubmit={async (body) => {
            setError(null)
            const r = await sanctionDecision(applicationId, body)
            if (r.result.startsWith('RECOMMENDED')) {
              sn.setData(r.sanction)
              onStageChange(`Recommended to ${r.result.replace('RECOMMENDED_TO_', '')} level.`, true)
            } else {
              onStageChange({ SANCTIONED: 'Loan sanctioned.', REJECTED: 'Application rejected.', QUERY_RAISED: 'Sent back with a query.' }[r.result])
            }
          }} />
        </section>
      )}

      {d.sanctions.length > 0 && (
        <section className="border-t border-brand-border px-5 py-4">
          <h3 className="mb-2 text-[13px] font-semibold text-brand-slate">Sanctions</h3>
          <ul className="space-y-2">
            {d.sanctions.map((s) => {
              const t = s.terms
              return (
                <li key={t.sanctionId} className="rounded-lg border border-brand-border px-3.5 py-3 text-[12.5px]" data-testid={`sanction-${t.status}`}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-mono font-semibold">{t.sanctionNo}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${STATUS_CLS[t.status]}`}>{humanize(t.status)}</span>
                    <span className="text-brand-dim">by {s.sanctionedByName} · {formatDateTime(s.at)}</span>
                  </div>
                  <p className="mt-1.5"><b className="text-[14px]">{formatInr(t.amount, { decimals: false })}</b> @ {Number(t.roi).toFixed(2)}% · {t.tenureMonths} months ·
                    EMI <b>{formatInr(t.emi)}</b> · processing fee {formatInr(t.processingFee)} + GST {formatInr(t.feeGst)} · valid till {formatDate(t.validTill)}</p>
                  {t.conditions.length > 0 && <ul className="mt-1 list-disc pl-5 text-brand-slate">{t.conditions.map((c) => <li key={c.id}>{c.text} <span className="text-brand-dim">({humanize(c.type)}, {humanize(c.status)})</span></li>)}</ul>}
                  {s.remarks && <p className="mt-1 text-brand-dim">“{s.remarks}”</p>}
                </li>
              )
            })}
          </ul>
          {a.canRevise && <ReviseForm defaults={d.defaults} current={d.sanctions[0].terms}
            onSubmit={async (body) => { sn.setData(await reviseSanction(applicationId, body)) }} />}
        </section>
      )}
    </Card>
  )
}

function DecisionForm({ defaults, onSubmit }) {
  const [f, setF] = useState({ action: 'APPROVE', amount: defaults.amount, roi: Number(defaults.roi).toFixed(2), tenure: defaults.tenureMonths, remarks: '', reasonCode: '' })
  const [conditions, setConditions] = useState([])
  const [reasons, setReasons] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => { getMaster('reason-REJECTION').then(setReasons).catch(() => {}) }, [])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const needsTerms = f.action === 'APPROVE'
  const valid = (f.action === 'APPROVE' && f.amount && f.roi && f.tenure)
    || (f.action === 'REJECT' && f.reasonCode) || (f.action === 'SEND_BACK' && f.remarks.trim().length >= 5)
    || (f.action === 'RECOMMEND' && f.amount && f.remarks.trim())
  const submit = async () => {
    setBusy(true); setError(null)
    try {
      await onSubmit({ action: f.action, amount: f.amount === '' ? null : Number(f.amount), roi: needsTerms ? Number(f.roi) : null,
        tenure: needsTerms ? Number(f.tenure) : null, remarks: f.remarks.trim() || null, reasonCode: f.reasonCode || null,
        conditions: needsTerms ? conditions.filter((c) => c.text.trim()) : null })
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-3" data-testid="sanction-form">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Decision">
        {ACTIONS.map((x) => (
          <button key={x.code} type="button" role="radio" aria-checked={f.action === x.code} onClick={() => setF({ ...f, action: x.code })}
            className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${f.action === x.code ? 'border-brand-red bg-brand-redSoft text-brand-red' : 'border-brand-border hover:bg-brand-bg'}`}>{x.label}</button>
        ))}
      </div>
      {(f.action === 'APPROVE' || f.action === 'RECOMMEND') && (
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Amount (₹)" name="snAmount" type="number" value={f.amount} onChange={set('amount')}
            hint={`Requested ${formatInr(defaults.requestedAmount, { decimals: false })}${defaults.eligibleAmount ? ` · eligible ${formatInr(defaults.eligibleAmount, { decimals: false })}` : ''}`} />
          {needsTerms && <FormField label="ROI (% p.a.)" name="snRoi" type="number" step="0.01" value={f.roi} onChange={set('roi')}
            hint={`Card rate ${Number(defaults.cardRate).toFixed(2)}% (minimum)`} />}
          {needsTerms && <FormField label="Tenure (months)" name="snTenure" type="number" value={f.tenure} onChange={set('tenure')}
            hint={`${defaults.minTenure}–${defaults.maxTenure} months`} />}
        </div>
      )}
      {f.action === 'REJECT' && <FormField label="Rejection reason" name="snReason" as="select" required options={reasons} value={f.reasonCode} onChange={set('reasonCode')} />}
      {needsTerms && (
        <div>
          <p className="mb-1 text-[12.5px] font-semibold">Conditions</p>
          {conditions.map((c, i) => (
            <div key={i} className="mb-2 flex gap-2">
              <input aria-label={`Condition ${i + 1}`} className="se-input flex-1" value={c.text} placeholder="e.g. e-NACH mandate registered"
                onChange={(e) => setConditions(conditions.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
              <select aria-label={`Condition ${i + 1} type`} className="se-input w-auto" value={c.type}
                onChange={(e) => setConditions(conditions.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
                <option value="PRE_DISBURSAL">Pre-disbursal</option><option value="POST_DISBURSAL">Post-disbursal</option>
              </select>
              <button type="button" aria-label="Remove condition" className="px-2 text-brand-dim hover:text-brand-red" onClick={() => setConditions(conditions.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setConditions([...conditions, { text: '', type: 'PRE_DISBURSAL' }])}>Add condition</Button>
        </div>
      )}
      <FormField label={f.action === 'SEND_BACK' ? 'Query to the analyst' : 'Remarks'} name="snRemarks" required={f.action === 'SEND_BACK' || f.action === 'RECOMMEND'}>
        <textarea id="f-snRemarks" rows={2} maxLength={1000} className="se-input h-auto py-2" value={f.remarks} onChange={set('remarks')} />
      </FormField>
      {error && <Alert error={error} />}
      <Button loading={busy} disabled={!valid} variant={f.action === 'REJECT' ? 'danger' : 'primary'} onClick={submit}>
        {{ APPROVE: 'Sanction loan', REJECT: 'Reject application', SEND_BACK: 'Send back', RECOMMEND: 'Recommend' }[f.action]}</Button>
    </div>
  )
}

function ReviseForm({ current, onSubmit }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ amount: current.amount, roi: Number(current.roi).toFixed(2), tenure: current.tenureMonths, remarks: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  if (!open) return <Button size="sm" variant="secondary" className="mt-3" onClick={() => setOpen(true)}>Revise terms (re-sanction)</Button>
  return (
    <div className="mt-3 grid gap-3 rounded-lg border border-dashed border-brand-border p-3 sm:grid-cols-3">
      <FormField label="Amount (₹)" name="rvAmount" type="number" value={f.amount} onChange={set('amount')} />
      <FormField label="ROI (%)" name="rvRoi" type="number" step="0.01" value={f.roi} onChange={set('roi')} />
      <FormField label="Tenure (months)" name="rvTenure" type="number" value={f.tenure} onChange={set('tenure')} />
      <FormField label="Reason for revision" name="rvRemarks" required className="sm:col-span-3" value={f.remarks} onChange={set('remarks')} />
      {error && <div className="sm:col-span-3"><Alert error={error} /></div>}
      <div className="flex gap-2 sm:col-span-3">
        <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
        <Button size="sm" loading={busy} disabled={!f.remarks.trim()} onClick={async () => {
          setBusy(true); setError(null)
          try { await onSubmit({ amount: Number(f.amount), roi: Number(f.roi), tenure: Number(f.tenure), remarks: f.remarks.trim() }); setOpen(false) } catch (e) { setError(e) } finally { setBusy(false) }
        }}>Issue revised sanction</Button>
      </div>
    </div>
  )
}

function QueryAnswer({ onSubmit }) {
  const [f, setF] = useState({ response: '', target: 'UNDERWRITING' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-3">
      <FormField label="Answer" name="qResponse" required className="sm:col-span-2" value={f.response} onChange={(e) => setF({ ...f, response: e.target.value })} />
      <FormField label="Send case to" name="qTarget" as="select" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}
        options={[{ code: 'UNDERWRITING', label: 'Underwriting (re-assess)' }, { code: 'DOCS_PENDING', label: 'Documents (collect more)' }]} />
      {error && <div className="sm:col-span-3"><Alert error={error} /></div>}
      <div className="sm:col-span-3"><Button size="sm" loading={busy} disabled={f.response.trim().length < 5} onClick={async () => {
        setBusy(true); setError(null)
        try { await onSubmit({ response: f.response.trim(), target: f.target }) } catch (e) { setError(e) } finally { setBusy(false) }
      }}>Answer query</Button></div>
    </div>
  )
}

export default SanctionPanel
