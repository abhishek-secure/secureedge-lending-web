import { CheckCircle2, CircleDashed, Rocket } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { searchLoans } from '../../lms/lmsService'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import { useAsync } from '../../../hooks/useAsync'
import { humanize } from '../../../services/format'
import { clearCondition, getPreDisbursal, markReady } from '../documentation/docService'

/** LOS stage 8: pre-disbursal checklist and the LMS handoff (READY_FOR_DISBURSAL). */
function PreDisbursalPanel({ applicationId, onStageChange }) {
  const pd = useAsync(() => getPreDisbursal(applicationId), [applicationId])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [remarks, setRemarks] = useState({})
  const [loanId, setLoanId] = useState(null)
  const status = pd.data?.applicationStatus
  useEffect(() => {
    if (['READY_FOR_DISBURSAL', 'DISBURSED'].includes(status)) {
      searchLoans({ applicationId }).then((r) => setLoanId(r.content[0]?.id ?? null)).catch(() => {})
    }
  }, [status, applicationId])
  if (pd.loading && !pd.data) return <Card title="Pre-disbursal"><Loader /></Card>
  if (pd.error) return <Card title="Pre-disbursal"><Alert error={pd.error} /></Card>
  const d = pd.data
  return (
    <Card title={<span className="flex items-center gap-2"><Rocket size={18} className="text-brand-red" />Pre-disbursal check</span>}
      actions={d.canMarkReady && <Button size="sm" loading={busy === 'ready'} onClick={async () => {
        setBusy('ready'); setError(null)
        try { await markReady(applicationId); onStageChange('Ready for disbursal - handed over to LMS / operations.') } catch (e) { setError(e) } finally { setBusy(null) }
      }}>Ready for disbursal</Button>}>
      {error && <div className="mb-3"><Alert error={error} /></div>}
      {loanId && <p className="mb-3 text-[12.5px]"><Link className="font-semibold text-brand-blue hover:underline" to={`/lms/loans/${loanId}`}>Open the loan account →</Link></p>}
      <ul className="space-y-1.5 text-[12.5px]" data-testid="pd-checks">
        {d.checks.map((c) => (
          <li key={c.code} className="flex items-center gap-2">
            {c.passed ? <CheckCircle2 size={16} className="text-brand-green" /> : <CircleDashed size={16} className="text-brand-orange" />}
            <span className={c.passed ? '' : 'font-semibold'}>{c.label}</span><span className="text-brand-dim">· {c.detail}</span>
          </li>
        ))}
      </ul>
      {d.conditions.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[13px] font-semibold text-brand-slate">Sanction conditions</p>
          <ul className="space-y-2">
            {d.conditions.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-brand-border px-3 py-2 text-[12.5px]" data-testid={`condition-${c.id}`}>
                <span className="flex-1">{c.text} <span className="text-brand-dim">({humanize(c.type)})</span></span>
                <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${c.status === 'CLEARED' ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-amberSoft text-[#B7791F]'}`}>{humanize(c.status)}</span>
                {d.canClear && c.status === 'OPEN' && c.type === 'PRE_DISBURSAL' && (<>
                  <input aria-label={`Clearing remarks for condition ${c.id}`} className="se-input h-8 w-64" placeholder="How was it met? (min 5 chars)"
                    value={remarks[c.id] ?? ''} onChange={(e) => setRemarks({ ...remarks, [c.id]: e.target.value })} />
                  <Button size="sm" variant="secondary" loading={busy === c.id} disabled={(remarks[c.id] ?? '').trim().length < 5} onClick={async () => {
                    setBusy(c.id); setError(null)
                    try { pd.setData(await clearCondition(applicationId, c.id, remarks[c.id].trim())) } catch (e) { setError(e) } finally { setBusy(null) }
                  }}>Clear</Button></>)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

export default PreDisbursalPanel
