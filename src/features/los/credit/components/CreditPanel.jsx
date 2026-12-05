import { BadgeIndianRupee, Calculator, Gauge, Send, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../../../services/format'
import { addCollateral, completeCredit, getCredit, pullBureau, recordConsent, runAssessment, setObligation }
  from '../services/creditService'

/** Display names for scorecard factors and consent modes (codes come from configuration). */
const FACTOR_LABELS = { BUREAU_SCORE: 'Bureau score', AGE: 'Age', FOIR_PCT: 'FOIR %', MAX_DPD_12M: 'Max DPD (12 m)',
  ENQUIRIES_6M: 'Enquiries (6 m)' }
const CONSENT_LABELS = { OTP: 'OTP', SIGNED_FORM: 'Signed form', DIGITAL: 'Digital' }
const pct = (v, digits = 2) => (v == null ? '—' : `${(Number(v) * 100).toFixed(digits)}%`)
const GRADE_CLS = { A: 'bg-brand-greenSoft text-brand-green', B: 'bg-brand-greenSoft text-brand-green',
  C: 'bg-brand-amberSoft text-[#B7791F]', D: 'bg-brand-orangeSoft text-brand-orange', E: 'bg-brand-redSoft text-brand-redDark' }

/**
 * LOS stage 4 panel: consent → bureau → obligations / collateral → eligibility + scorecard → hand-off.
 * Every number shown comes from the server; the panel only formats it.
 */
function CreditPanel({ applicationId, onStageChange }) {
  const credit = useAsync(() => getCredit(applicationId), [applicationId])
  const [dialog, setDialog] = useState(null) // {kind, ...}
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  if (credit.loading && !credit.data) return <Card title="Credit assessment"><Loader /></Card>
  if (credit.error) return <Card title="Credit assessment"><Alert error={credit.error} /></Card>
  const d = credit.data
  const a = d.actions
  const elig = d.eligibility?.result
  const inputs = d.eligibility?.inputs

  const act = async (key, fn) => {
    setBusy(key); setError(null)
    try {
      credit.setData(await fn())
    } catch (e) {
      setError(e)
      throw e
    } finally {
      setBusy(null)
    }
  }
  const quiet = (p) => p.catch(() => {})
  const autoReject = d.score?.decision === 'AUTO_REJECT'

  return (
    <Card title={<span className="flex items-center gap-2"><Gauge size={18} className="text-brand-red" />Credit assessment</span>}
      actions={d.creditStage && <>
        {a.canAssess && <Button size="sm" variant="secondary" icon={Calculator} loading={busy === 'assess'}
          onClick={() => quiet(act('assess', () => runAssessment(applicationId)))}>{d.score ? 'Re-run assessment' : 'Run eligibility & scorecard'}</Button>}
        {a.canComplete && <Button size="sm" variant={autoReject ? 'danger' : 'primary'} icon={autoReject ? ShieldAlert : Send}
          onClick={() => setDialog({ kind: 'complete' })}>{autoReject ? `Reject (grade ${d.score.grade})` : 'Send to underwriting'}</Button>}
      </>}
      bodyClassName="p-0">
      {error && <div className="px-5 pt-4"><Alert error={error} /></div>}
      {d.creditStage && d.blockers.length > 0 && (
        <div className="px-5 pt-4" data-testid="credit-blockers"><Alert tone="info">To run the assessment: {d.blockers.join(' · ')}</Alert></div>
      )}
      {d.assessmentStale && <div className="px-5 pt-4"><Alert tone="info">Inputs changed after the last assessment — run it again before sending on.</Alert></div>}
      {!d.creditStage && !['DRAFT', 'KYC_PENDING', 'KYC_VERIFIED', 'DOCS_PENDING'].includes(d.applicationStatus) && (
        <p className="px-5 pt-4 text-[12.5px] text-brand-dim">Read-only: the application is {humanize(d.applicationStatus).toLowerCase()}.</p>
      )}

      {/* applicants: consent + bureau */}
      <section className="px-5 py-4">
        <h3 className="mb-2 text-[13px] font-semibold text-brand-slate">Applicants &amp; bureau</h3>
        <ul className="space-y-2">
          {d.applicants.map((p) => {
            const b = p.bureau
            const s = b?.summary
            return (
              <li key={p.applicantId} className="rounded-lg border border-brand-border px-3.5 py-3" data-testid={`credit-applicant-${p.role}`}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-[180px] flex-1">
                    <p className="text-[13px] font-semibold">{p.name} <span className="font-normal text-brand-dim">· {humanize(p.role)}</span></p>
                    <p className="text-[11.5px] text-brand-dim">
                      {humanize(p.employmentType)} · {formatInr(p.monthlyIncome, { decimals: false })}/m{!p.incomeConsidered && ' · income not considered'}
                    </p>
                  </div>
                  <div className="text-[11.5px]">
                    {p.consent
                      ? <span className="rounded bg-brand-greenSoft px-2 py-0.5 font-semibold text-brand-green">Consent: {CONSENT_LABELS[p.consent.mode] ?? p.consent.mode}</span>
                      : <span className="rounded bg-brand-amberSoft px-2 py-0.5 font-semibold text-[#B7791F]">No consent</span>}
                  </div>
                  {b && (
                    <div className="text-right">
                      <p className="text-[20px] font-bold leading-none" data-testid="bureau-score">{b.outcome === 'HIT' ? b.score : humanize(b.outcome)}</p>
                      <p className="text-[11px] text-brand-dim">{b.bureau}{b.reused && ' · reused'} · valid till {formatDate(b.validTill)}</p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    {a.canConsent && !p.consent && <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'consent', applicant: p })}>Record consent</Button>}
                    {a.canPull && p.consent && (!b || b.outcome === 'ERROR') && (
                      <Button size="sm" loading={busy === `pull-${p.applicantId}`}
                        onClick={() => quiet(act(`pull-${p.applicantId}`, () => pullBureau(applicationId, p.applicantId)))}>
                        {b ? 'Retry bureau pull' : 'Pull bureau'}</Button>
                    )}
                  </div>
                </div>
                {b?.message && <p className="mt-1 text-[11.5px] text-brand-dim">{b.message}</p>}
                {s && (
                  <p className="mt-2 text-[12px] text-brand-slate">
                    {s.accounts.filter((x) => x.status === 'ACTIVE').length} active loans · EMI {formatInr(s.activeEmiTotal, { decimals: false })} ·
                    max DPD (12 m) <b>{s.maxDpd12m}</b> · enquiries (6 m) <b>{s.enquiries6m}</b>
                    {s.adverse && <span className="ml-2 rounded bg-brand-redSoft px-1.5 py-0.5 text-[11px] font-semibold text-brand-redDark">Settled / written-off history</span>}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {/* obligations */}
      {d.obligations.length > 0 && (
        <section className="border-t border-brand-border px-5 py-4">
          <h3 className="mb-2 text-[13px] font-semibold text-brand-slate">Existing obligations (counted in FOIR)</h3>
          <div className="overflow-x-auto">
            <table className="se-table w-full">
              <thead className="bg-brand-bg/60"><tr><th>Lender</th><th>Type</th><th className="!text-right">EMI</th><th className="!text-right">Outstanding</th><th>Counted</th><th /></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {d.obligations.map((o) => (
                  <tr key={o.id} className={o.considered ? '' : 'text-brand-dim'}>
                    <td>{o.lender}<div className="text-[11px] text-brand-dim">{o.source}</div></td>
                    <td>{humanize(o.loanType)}</td>
                    <td className="text-right">{formatInr(o.emi, { decimals: false })}</td>
                    <td className="text-right">{formatInr(o.outstanding, { decimals: false })}</td>
                    <td>{o.considered ? 'Yes' : <span title={o.exclusionReason}>No — {o.exclusionReason}</span>}</td>
                    <td className="text-right">{a.canEditObligations && (o.considered
                      ? <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'exclude', obligation: o })}>Exclude</Button>
                      : <Button size="sm" variant="ghost" loading={busy === `inc-${o.id}`}
                        onClick={() => quiet(act(`inc-${o.id}`, () => setObligation(applicationId, o.id, { considered: true })))}>Include</Button>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* collateral */}
      {(d.product.secured || d.collaterals.length > 0) && (
        <section className="border-t border-brand-border px-5 py-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-brand-slate">Collateral (max LTV {pct(d.product.maxLtv, 0)})</h3>
            {a.canAddCollateral && <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'collateral' })}>Add collateral</Button>}
          </div>
          {d.collaterals.length === 0 ? <p className="text-[12.5px] text-brand-dim">None recorded yet.</p> : (
            <ul className="space-y-1 text-[12.5px]">
              {d.collaterals.map((c) => (
                <li key={c.id}><b>{humanize(c.type)}</b> · {c.description} · {formatInr(c.marketValue, { decimals: false })} · valued {formatDate(c.valuationDate)} by {c.valuer}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* eligibility + score */}
      {elig && (
        <section className="grid gap-5 border-t border-brand-border px-5 py-4 lg:grid-cols-2" data-testid="credit-result">
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand-slate"><BadgeIndianRupee size={15} />Eligibility</h3>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-[12.5px]">
              <dt className="text-brand-dim">Net monthly income</dt><dd className="text-right">{formatInr(inputs.netMonthlyIncome)}</dd>
              <dt className="text-brand-dim">Existing EMIs counted</dt><dd className="text-right">{formatInr(inputs.existingEmis)}</dd>
              <dt className="text-brand-dim">Proposed EMI (requested)</dt><dd className="text-right">{formatInr(elig.proposedEmi.amount)}</dd>
              <dt className="text-brand-dim">FOIR (max {pct(inputs.maxFoir, 0)})</dt>
              <dd className={`text-right font-semibold ${Number(elig.foir) > Number(inputs.maxFoir) ? 'text-brand-redDark' : ''}`}>{pct(elig.foir)}</dd>
              <dt className="text-brand-dim">Max allowed EMI</dt><dd className="text-right">{formatInr(elig.maxAllowedEmi.amount)}</dd>
              <dt className="text-brand-dim">Income-based eligibility</dt><dd className="text-right">{formatInr(elig.incomeBasedEligible.amount, { decimals: false })}</dd>
              {elig.ltvCap && <><dt className="text-brand-dim">LTV cap · requested LTV {pct(elig.ltv)}</dt><dd className="text-right">{formatInr(elig.ltvCap.amount, { decimals: false })}</dd></>}
              <dt className="font-semibold">Eligible amount</dt>
              <dd className="text-right text-[15px] font-bold text-brand-red" data-testid="eligible-amount">{formatInr(elig.eligibleAmount.amount, { decimals: false })}</dd>
              <dt className="text-brand-dim">Limited by</dt><dd className="text-right">{humanize(elig.limitedBy)}</dd>
              <dt className="text-brand-dim">EMI at eligible amount</dt><dd className="text-right">{formatInr(elig.eligibleEmi.amount)}</dd>
            </dl>
          </div>
          {d.score && (
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-brand-slate">
                Scorecard {d.score.scorecard} v{d.score.version}
                <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${GRADE_CLS[d.score.grade] ?? ''}`} data-testid="score-grade">
                  {Number(d.score.total).toFixed(2)} · Grade {d.score.grade}</span>
              </h3>
              <table className="w-full text-[12px]">
                <thead className="text-brand-dim"><tr><th className="py-1 text-left font-semibold">Factor</th><th className="text-left font-semibold">Value</th><th className="text-left font-semibold">Band</th><th className="text-right font-semibold">Points × weight</th></tr></thead>
                <tbody>
                  {d.score.breakdown.map((l) => (
                    <tr key={l.param} className="border-t border-brand-border">
                      <td className="py-1">{FACTOR_LABELS[l.param] ?? humanize(l.param)}</td><td>{l.value ?? '—'}</td><td>{l.band}</td>
                      <td className="text-right">{l.points} × {l.weight}% = <b>{Number(l.weighted).toFixed(2)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[12px] text-brand-slate">
                Decision: <b>{humanize(d.score.decision)}</b>
                {Number(d.score.roiPremium) > 0 && <> · risk premium +{Number(d.score.roiPremium).toFixed(2)}%</>}
                {d.indicativeRoi != null && <> · indicative ROI <b>{Number(d.indicativeRoi).toFixed(2)}%</b></>}
                <span className="text-brand-dim"> · run {formatDateTime(d.score.at)}</span>
              </p>
            </div>
          )}
        </section>
      )}

      <ConsentModal target={dialog?.kind === 'consent' ? dialog.applicant : null} onClose={() => setDialog(null)}
        onSave={(body) => act('consent', () => recordConsent(applicationId, { applicantId: dialog.applicant.applicantId, ...body }))} />
      <ReasonModal open={dialog?.kind === 'exclude'} title={`Exclude ${dialog?.obligation?.lender ?? ''} EMI from FOIR`}
        label="Reason and evidence (min 5 characters)" onClose={() => setDialog(null)}
        onSave={(reason) => act('exclude', () => setObligation(applicationId, dialog.obligation.id, { considered: false, reason }))} />
      <CollateralModal open={dialog?.kind === 'collateral'} onClose={() => setDialog(null)}
        onSave={(body) => act('collateral', () => addCollateral(applicationId, body))} />
      <ReasonModal open={dialog?.kind === 'complete'} optional
        title={autoReject ? `Reject application (scorecard grade ${d.score?.grade})` : 'Send to underwriting'}
        label="Remarks" danger={autoReject}
        intro={autoReject
          ? 'The scorecard grade is in the auto-reject band. The application will be rejected with reason "Scorecard reject" and the customer informed.'
          : `Eligible ${formatInr(elig?.eligibleAmount?.amount, { decimals: false })} · grade ${d.score?.grade}. The application moves to underwriting (policy rules and deviations).`}
        confirm={autoReject ? 'Reject application' : 'Send'} onClose={() => setDialog(null)}
        onSave={async (remarks) => {
          const r = await completeCredit(applicationId, remarks)
          onStageChange(r.status === 'REJECTED' ? 'Application rejected on scorecard grade.' : 'Sent to underwriting.')
        }} />
    </Card>
  )
}

function ConsentModal({ target, onClose, onSave }) {
  const [form, setForm] = useState({ mode: 'OTP', reference: '' })
  return (
    <FormModal open={Boolean(target)} title={`Bureau consent — ${target?.name ?? ''}`} onClose={onClose} confirm="Record consent"
      onSave={() => onSave({ mode: form.mode, reference: form.reference.trim() || null })}>
      <p className="mb-3 text-[12.5px] text-brand-slate">The customer agrees that the bank may pull their credit report for this application (DPDP Act).
        Recorded with time and your user id.</p>
      <div className="space-y-3">
        <FormField label="How was consent given?" name="consentMode" as="select" required value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}
          options={[{ code: 'OTP', label: 'OTP to registered mobile' }, { code: 'SIGNED_FORM', label: 'Signed consent form' }, { code: 'DIGITAL', label: 'Digital (online journey)' }]} />
        <FormField label="Reference (OTP txn / form no.)" name="consentRef" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
      </div>
    </FormModal>
  )
}

function CollateralModal({ open, onClose, onSave }) {
  const [f, setF] = useState({ type: 'GOLD', description: '', marketValue: '', valuationDate: '', valuer: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <FormModal open={open} title="Add collateral" onClose={onClose} confirm="Add"
      disabled={!f.description || !f.marketValue || !f.valuationDate || !f.valuer}
      onSave={() => onSave({ ...f, marketValue: Number(f.marketValue) })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Type" name="colType" as="select" required value={f.type} onChange={set('type')}
          options={['PROPERTY', 'GOLD', 'VEHICLE', 'FD'].map((c) => ({ code: c, label: humanize(c) }))} />
        <FormField label="Market value (₹)" name="colValue" type="number" required value={f.marketValue} onChange={set('marketValue')} />
        <FormField label="Description" name="colDesc" required value={f.description} onChange={set('description')} className="sm:col-span-2" />
        <FormField label="Valuation date" name="colDate" type="date" required value={f.valuationDate} onChange={set('valuationDate')} />
        <FormField label="Valuer" name="colValuer" required value={f.valuer} onChange={set('valuer')} />
      </div>
    </FormModal>
  )
}

function ReasonModal({ open, title, label, intro, optional = false, danger = false, confirm = 'Save', onClose, onSave }) {
  const [text, setText] = useState('')
  return (
    <FormModal open={open} title={title} onClose={onClose} confirm={confirm} danger={danger}
      disabled={!optional && text.trim().length < 5} onSave={async () => { await onSave(text.trim()); setText('') }}>
      {intro && <p className="mb-3 text-[12.5px] text-brand-slate">{intro}</p>}
      <FormField label={label} name="reasonText" required={!optional}>
        <textarea id="f-reasonText" rows={3} maxLength={300} className="se-input h-auto py-2" value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
    </FormModal>
  )
}

/** Modal with its own busy/error handling; closes on success. */
function FormModal({ open, title, onClose, onSave, confirm, disabled, danger, children }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!open) return null
  const save = async () => {
    setBusy(true); setError(null)
    try { await onSave(); onClose() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open title={title} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={disabled} onClick={save}>{confirm}</Button></>}>
      {children}
      {error && <div className="mt-3"><Alert error={error} /></div>}
    </Modal>
  )
}

export default CreditPanel
