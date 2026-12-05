import { ClipboardCheck, Scale, Send } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime, formatInr, humanize } from '../../../../services/format'
import { decideDeviation, getUnderwriting, justifyDeviation, runPolicyCheck, saveAppraisal, submitUnderwriting } from '../uwService'

const RESULT_CLS = { PASS: 'bg-brand-greenSoft text-brand-green', FAIL: 'bg-brand-redSoft text-brand-redDark', ERROR: 'bg-brand-amberSoft text-[#B7791F]' }
const DEV_CLS = { PENDING: 'bg-brand-amberSoft text-[#B7791F]', APPROVED: 'bg-brand-greenSoft text-brand-green', REJECTED: 'bg-brand-redSoft text-brand-redDark' }

/** LOS stage 5: policy check, deviations (justify / decide within delegation), appraisal note, submit. */
function UnderwritingPanel({ applicationId, onStageChange }) {
  const uw = useAsync(() => getUnderwriting(applicationId), [applicationId])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [deciding, setDeciding] = useState(null)

  if (uw.loading && !uw.data) return <Card title="Underwriting"><Loader /></Card>
  if (uw.error) return <Card title="Underwriting"><Alert error={uw.error} /></Card>
  const d = uw.data
  const a = d.actions
  const run = async (key, fn) => {
    setBusy(key); setError(null)
    try { uw.setData(await fn()) } catch (e) { setError(e); throw e } finally { setBusy(null) }
  }
  const quiet = (p) => p.catch(() => {})
  const failed = d.rules.filter((r) => r.result !== 'PASS')

  return (
    <Card title={<span className="flex items-center gap-2"><Scale size={18} className="text-brand-red" />Underwriting &amp; policy</span>}
      actions={<>
        {a.canPolicyCheck && <Button size="sm" variant="secondary" icon={ClipboardCheck} loading={busy === 'check'}
          onClick={() => quiet(run('check', () => runPolicyCheck(applicationId)))}>{d.policyRun ? 'Re-run policy check' : 'Run policy check'}</Button>}
        {a.canSubmit && <Button size="sm" icon={Send} loading={busy === 'submit'} onClick={async () => {
          setBusy('submit'); setError(null)
          try {
            const r = await submitUnderwriting(applicationId)
            onStageChange(r.status === 'DEVIATION_APPROVAL' ? 'Submitted for deviation approval.' : 'Submitted for sanction.')
          } catch (e) { setError(e) } finally { setBusy(null) }
        }}>Submit</Button>}
      </>}
      bodyClassName="p-0">
      {error && <div className="px-5 pt-4"><Alert error={error} /></div>}
      {d.blockers.length > 0 && <div className="px-5 pt-4" data-testid="uw-blockers"><Alert tone="info">Before submitting: {d.blockers.join(' · ')}</Alert></div>}

      {d.policyRun > 0 && (
        <section className="px-5 py-4">
          <h3 className="mb-2 text-[13px] font-semibold text-brand-slate">
            Policy check run {d.policyRun} · {d.rules.length - failed.length} of {d.rules.length} rules passed
          </h3>
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="policy-results">
              <thead className="bg-brand-bg/60"><tr><th>Rule</th><th>Severity</th><th>Result</th><th>Actual values</th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {d.rules.map((r) => (
                  <tr key={r.ruleCode}>
                    <td><span className="font-semibold">{r.description}</span><div className="font-mono text-[11px] text-brand-dim">{r.ruleCode} v{r.version}: {r.expression}</div></td>
                    <td>{r.severity === 'HARD_REJECT' ? 'Hard reject' : `Deviation L${r.level}`}</td>
                    <td><span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${RESULT_CLS[r.result]}`}>{r.result}</span></td>
                    <td className="!whitespace-normal font-mono text-[11.5px]">{r.actual}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {d.deviations.length > 0 && (
        <section className="border-t border-brand-border px-5 py-4">
          <h3 className="mb-2 text-[13px] font-semibold text-brand-slate">Deviations</h3>
          <ul className="space-y-2">
            {d.deviations.map((dv) => (
              <li key={dv.id} className="rounded-lg border border-brand-border px-3.5 py-3" data-testid={`deviation-${dv.ruleCode}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-brand-orangeSoft px-1.5 py-0.5 text-[11px] font-bold text-brand-orange">L{dv.level}</span>
                  <span className="flex-1 text-[13px] font-semibold">{dv.description} <span className="font-mono text-[11.5px] font-normal text-brand-dim">({dv.actual})</span></span>
                  <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${DEV_CLS[dv.status]}`}>{humanize(dv.status)}</span>
                  {dv.canDecide && <>
                    <Button size="sm" variant="secondary" onClick={() => setDeciding({ dv, decision: 'APPROVE' })}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => setDeciding({ dv, decision: 'REJECT' })}>Reject</Button>
                  </>}
                </div>
                {a.canAppraise && dv.status === 'PENDING'
                  ? <JustificationEditor dv={dv} onSave={(text) => run(`j-${dv.id}`, () => justifyDeviation(applicationId, dv.id, text))} />
                  : <p className="mt-1.5 text-[12.5px] text-brand-slate">{dv.justification ? <>Justification: “{dv.justification}”</> : 'No justification yet.'}</p>}
                {dv.decidedByName && <p className="mt-1 text-[12px] text-brand-dim">{humanize(dv.status)} by {dv.decidedByName} · {formatDateTime(dv.decidedAt)} — “{dv.decisionRemarks}”</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="border-t border-brand-border px-5 py-4">
        <h3 className="mb-2 text-[13px] font-semibold text-brand-slate">Appraisal note</h3>
        {d.appraisal && (
          <div className="mb-3 rounded-lg bg-brand-bg px-4 py-3 text-[12.5px]" data-testid="appraisal-note">
            <p><b>{humanize(d.appraisal.recommendation)}</b> · {formatInr(d.appraisal.recommendedAmount, { decimals: false })} · {d.appraisal.recommendedTenure} months
              <span className="text-brand-dim"> · {d.appraisal.analystName} · {formatDateTime(d.appraisal.at)}</span></p>
            <p className="mt-1 whitespace-pre-line text-brand-slate">{d.appraisal.notes}</p>
          </div>
        )}
        {a.canAppraise && <AppraisalForm initial={d.appraisal} credit={d.credit}
          onSave={(body) => run('appraise', () => saveAppraisal(applicationId, body))} />}
        {!d.appraisal && !a.canAppraise && <p className="text-[12.5px] text-brand-dim">Not written yet.</p>}
      </section>

      <DecisionModal target={deciding} onClose={() => setDeciding(null)} onDecide={async (remarks) => {
        const r = await decideDeviation(applicationId, deciding.dv.id, { decision: deciding.decision, remarks })
        if (r.status === 'DEVIATION_APPROVAL') uw.setData(r.underwriting)
        else onStageChange(r.status === 'REJECTED' ? 'Deviation rejected - application rejected.' : 'All deviations approved. Sent for sanction.')
      }} />
    </Card>
  )
}

function JustificationEditor({ dv, onSave }) {
  const [text, setText] = useState(dv.justification ?? '')
  const [saving, setSaving] = useState(false)
  const dirty = text.trim() !== (dv.justification ?? '')
  return (
    <div className="mt-2 flex gap-2">
      <textarea aria-label={`Justification for ${dv.ruleCode}`} rows={2} maxLength={1000} className="se-input h-auto flex-1 py-2 text-[12.5px]"
        placeholder="Mitigants: e.g. co-applicant income, lower amount, collateral, employer category…" value={text} onChange={(e) => setText(e.target.value)} />
      <Button size="sm" variant="secondary" loading={saving} disabled={!dirty || text.trim().length < 10}
        onClick={async () => { setSaving(true); try { await onSave(text.trim()) } catch { /* shown by panel */ } finally { setSaving(false) } }}>Save</Button>
    </div>
  )
}

function AppraisalForm({ initial, credit, onSave }) {
  const [f, setF] = useState({
    recommendation: initial?.recommendation ?? 'APPROVE',
    recommendedAmount: initial?.recommendedAmount ?? credit?.eligibleAmount ?? '',
    recommendedTenure: initial?.recommendedTenure ?? '',
    notes: initial?.notes ?? '',
  })
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <FormField label="Recommendation" name="uwRec" as="select" value={f.recommendation} onChange={set('recommendation')}
        options={[{ code: 'APPROVE', label: 'Approve' }, { code: 'REJECT', label: 'Reject' }]} />
      <FormField label="Recommended amount (₹)" name="uwAmount" type="number" value={f.recommendedAmount} onChange={set('recommendedAmount')}
        hint={credit && `Eligible ${formatInr(credit.eligibleAmount, { decimals: false })} · grade ${credit.grade}`} />
      <FormField label="Tenure (months)" name="uwTenure" type="number" value={f.recommendedTenure} onChange={set('recommendedTenure')} />
      <FormField label="Appraisal notes" name="uwNotes" className="sm:col-span-3">
        <textarea id="f-uwNotes" rows={4} maxLength={4000} className="se-input h-auto py-2" value={f.notes} onChange={set('notes')}
          placeholder="Income assessment, obligations, bureau observations, deviations and mitigants, recommendation (min 20 characters)" />
      </FormField>
      <div className="sm:col-span-3">
        <Button size="sm" loading={saving} disabled={f.notes.trim().length < 20 || !f.recommendedAmount || !f.recommendedTenure}
          onClick={async () => {
            setSaving(true)
            try { await onSave({ ...f, recommendedAmount: Number(f.recommendedAmount), recommendedTenure: Number(f.recommendedTenure), notes: f.notes.trim() }) } catch { /* shown */ } finally { setSaving(false) }
          }}>{initial ? 'Save new version' : 'Save appraisal note'}</Button>
      </div>
    </div>
  )
}

function DecisionModal({ target, onClose, onDecide }) {
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!target) return null
  const approve = target.decision === 'APPROVE'
  return (
    <Modal open title={`${approve ? 'Approve' : 'Reject'} deviation ${target.dv.ruleCode} (L${target.dv.level})`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Back</Button>
        <Button variant={approve ? 'primary' : 'danger'} loading={busy} disabled={remarks.trim().length < 5} onClick={async () => {
          setBusy(true); setError(null)
          try { await onDecide(remarks.trim()); setRemarks(''); onClose() } catch (e) { setError(e) } finally { setBusy(false) }
        }}>{approve ? 'Approve deviation' : 'Reject deviation'}</Button></>}>
      <p className="mb-3 text-[12.5px] text-brand-slate">{target.dv.description} — {target.dv.actual}.
        {!approve && ' Rejecting a deviation rejects the application.'} Justification: “{target.dv.justification}”</p>
      <FormField label="Remarks" name="devRemarks" required>
        <textarea id="f-devRemarks" rows={3} maxLength={500} className="se-input h-auto py-2" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </FormField>
      <div className="mt-3"><Alert error={error} /></div>
    </Modal>
  )
}

export default UnderwritingPanel
