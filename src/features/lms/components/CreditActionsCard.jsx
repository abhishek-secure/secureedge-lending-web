import { ShieldAlert, Shuffle } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDateTime, formatInr, humanize } from '../../../services/format'
import { approveNpaAction, approveRestructure, npaActions, requestNpaAction, requestRestructure, restructureRequests } from '../lmsService'

/** Restructure (maker-checker) and LOSS / write-off (maker-checker) on Loan 360. */
function CreditActionsCard({ loan, onDone }) {
  const { can } = useAuth()
  const rs = useAsync(() => restructureRequests(loan.id), [loan.id, loan.status])
  const na = useAsync(() => npaActions(loan.id), [loan.id, loan.status])
  const [f, setF] = useState({ roi: Number(loan.roi).toFixed(2), amortisingInstallments: '', interestOnlyMonths: '0', reason: '' })
  const [act, setAct] = useState({ action: 'MARK_LOSS', reason: '' })
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const run = async (k, fn, msg) => {
    setBusy(k); setError(null)
    try { await fn(); rs.setData(await restructureRequests(loan.id)); na.setData(await npaActions(loan.id)); await onDone(msg) } catch (e) { setError(e) } finally { setBusy(null) }
  }
  const pendingRs = (rs.data ?? []).find((r) => r.status === 'REQUESTED')
  const pendingNa = (na.data ?? []).find((r) => r.status === 'REQUESTED')
  const npa = !['STANDARD', 'SMA_0', 'SMA_1', 'SMA_2'].includes(loan.assetClass)
  const canRestructure = ['ACTIVE', 'OVERDUE', 'NPA'].includes(loan.status)
  return (
    <Card title={<span className="flex items-center gap-2"><Shuffle size={18} className="text-brand-red" />Restructure &amp; NPA actions</span>}>
      {error && <div className="mb-3"><Alert error={error} /></div>}
      {loan.monitoringUntil && <p className="mb-3 text-[12.5px]">Restructured · monitoring period until <b>{loan.monitoringUntil}</b> (no upgrade before then).</p>}
      {pendingRs ? (
        <div className="mb-3 rounded-lg bg-brand-bg p-3 text-[12.5px]" data-testid="restructure-pending">
          <p>Restructure requested: ROI {Number(pendingRs.roi).toFixed(2)}%, {pendingRs.interest_only_months} interest-only month(s), then {pendingRs.amortising_installments} EMIs of <b>{formatInr(pendingRs.preview_emi)}</b> on {formatInr(pendingRs.principal_after)} (overdue interest capitalised).</p>
          <p className="text-brand-dim">“{pendingRs.reason}” · {formatDateTime(pendingRs.requested_at)}</p>
          {can('LMS_RESTRUCTURE:APPROVE') && <Button className="mt-2" size="sm" loading={busy === 'ar'}
            onClick={() => run('ar', () => approveRestructure(loan.id, pendingRs.id), 'Restructure approved. The account is downgraded to sub-standard (RBI).')}>Approve restructure</Button>}
        </div>
      ) : canRestructure && can('LMS_RESTRUCTURE:REQUEST') && (
        <div className="mb-3 grid gap-3 sm:grid-cols-4" data-testid="restructure-form">
          <FormField label="New ROI (%)" name="rsRoi" type="number" step="0.01" value={f.roi} onChange={(e) => setF({ ...f, roi: e.target.value })} />
          <FormField label="EMIs after" name="rsEmis" type="number" value={f.amortisingInstallments} onChange={(e) => setF({ ...f, amortisingInstallments: e.target.value })} />
          <FormField label="Interest-only months" name="rsIo" as="select" value={f.interestOnlyMonths} onChange={(e) => setF({ ...f, interestOnlyMonths: e.target.value })}
            options={[0, 1, 2, 3, 4, 5, 6].map((n) => ({ code: String(n), label: String(n) }))} />
          <FormField label="Reason" name="rsReason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          <div className="sm:col-span-4"><Button size="sm" variant="secondary" loading={busy === 'rr'} disabled={!f.amortisingInstallments || f.reason.trim().length < 10}
            onClick={() => run('rr', () => requestRestructure(loan.id, { roi: Number(f.roi), amortisingInstallments: Number(f.amortisingInstallments),
              interestOnlyMonths: Number(f.interestOnlyMonths), reason: f.reason.trim() }), 'Restructure requested - awaiting approval.')}>Request restructure</Button></div>
        </div>
      )}
      {npa && loan.status !== 'WRITTEN_OFF' && (
        <div className="border-t border-brand-border pt-3">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><ShieldAlert size={15} />NPA actions</p>
          {pendingNa ? (
            <div className="text-[12.5px]" data-testid="npa-pending">
              <p>{humanize(pendingNa.action)} requested: “{pendingNa.reason}”</p>
              {can('LMS_NPA:APPROVE') && <Button className="mt-2" size="sm" variant="danger" loading={busy === 'an'}
                onClick={() => run('an', () => approveNpaAction(loan.id, pendingNa.id), `${humanize(pendingNa.action)} approved.`)}>Approve {humanize(pendingNa.action).toLowerCase()}</Button>}
            </div>
          ) : can('LMS_NPA:REQUEST') && (
            <div className="flex flex-wrap items-end gap-2">
              <FormField label="Action" name="npaAction" as="select" value={act.action} onChange={(e) => setAct({ ...act, action: e.target.value })}
                options={[{ code: 'MARK_LOSS', label: 'Mark as loss asset' }, { code: 'WRITE_OFF', label: 'Technical write-off' }]} />
              <FormField label="Reason" name="npaReason" value={act.reason} onChange={(e) => setAct({ ...act, reason: e.target.value })} />
              <Button size="sm" variant="secondary" loading={busy === 'rn'} disabled={act.reason.trim().length < 10}
                onClick={() => run('rn', () => requestNpaAction(loan.id, { action: act.action, reason: act.reason.trim() }), 'Request submitted for approval.')}>Request</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

export default CreditActionsCard
