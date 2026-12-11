import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Loader from '../../../components/ui/Loader'
import Modal from '../../../components/ui/Modal'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { useUserNames } from '../../../hooks/useUserNames'
import { formatDate, formatDateTime, formatInr } from '../../../services/format'
import { DecisionModal } from '../charges/ChargeModals'
import { REQUEST_LABEL, REQUEST_STYLE, SERVICED } from '../charges/chargesService'
import { applyRoiReset, decideDueDateChange, listDueDateChanges, OPTIONS, previewRoiReset, requestDueDateChange } from './servicingService'

const pct = (v) => (v === null || v === undefined ? '—' : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 4 })}%`)

/** ROI reset of a floating-rate loan: preview (changes nothing), then apply. */
function RoiResetSection({ loan, onChange }) {
  const { can } = useAuth()
  const canApply = can('LMS_ROI_RESET:APPLY')
  const [option, setOption] = useState('CHANGE_EMI')
  const preview = useAsync(() => previewRoiReset(loan.id, option), [loan.id, option])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const p = preview.data
  const notFloating = preview.error?.code === 'ROI-101'

  const apply = async () => {
    setBusy(true); setError(null)
    try {
      const r = await applyRoiReset(loan.id, option)
      setNotice(r.result === 'RESET' ? `ROI reset to ${pct(r.newRoi)}: EMI ${formatInr(r.newEmi)}, ${r.newRemainingInstallments} instalments left.` : 'Already at the new rate: nothing changed.')
      preview.reload(); onChange()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <section className="border-b border-brand-border p-4">
      <h3 className="mb-1 text-[13.5px] font-semibold">ROI reset (floating rate)</h3>
      <p className="mb-3 text-[12.5px] text-brand-slate">New ROI = the approved benchmark rate in force today + this loan&apos;s spread. The spread is fixed on the first reset.</p>
      {notFloating ? <p className="text-[13px] text-brand-dim">This is a fixed-rate loan: ROI reset does not apply.</p> : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4 text-[13px]">
            {OPTIONS.map((o) => (
              <label key={o.code} className="flex items-center gap-2"><input type="radio" className="accent-brand-red" checked={option === o.code} onChange={() => setOption(o.code)} />{o.label}</label>
            ))}
          </div>
          {preview.loading && !p ? <Loader /> : preview.error ? <Alert error={preview.error} /> : p && (
            <div className="overflow-x-auto">
              <table className="se-table w-full max-w-2xl" data-testid="roi-preview">
                <thead className="bg-brand-bg/60"><tr><th /><th>Now</th><th>After reset</th></tr></thead>
                <tbody className="divide-y divide-brand-border">
                  <tr><td className="text-brand-slate">Rate of interest</td><td>{pct(p.oldRoi)}</td><td className="font-semibold">{pct(p.newRoi)}</td></tr>
                  <tr><td className="text-brand-slate">EMI</td><td>{formatInr(p.oldEmi)}</td><td className="font-semibold">{formatInr(p.newEmi)}</td></tr>
                  <tr><td className="text-brand-slate">Instalments left</td><td>{p.oldRemainingInstallments}</td><td className="font-semibold">{p.newRemainingInstallments}</td></tr>
                </tbody>
              </table>
              <p className="mt-2 text-[12px] text-brand-slate">{p.benchmark} {pct(p.benchmarkRate)} (from {formatDate(p.rateEffectiveFrom)}) + spread {pct(p.spread)} · principal {formatInr(p.principal)}</p>
            </div>
          )}
          {notice && <Alert tone="success">{notice}</Alert>}
          <Alert error={error} />
          {p?.result === 'NO_CHANGE' && <p className="text-[12.5px] text-brand-dim">The loan is already at this rate.</p>}
          {canApply && p?.result === 'PREVIEW' && SERVICED.includes(loan.status) && <Button size="sm" loading={busy} onClick={apply}>Apply reset</Button>}
        </div>
      )}
    </section>
  )
}

function DueDateRequestModal({ loan, onClose, onDone }) {
  const [day, setDay] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const d = Number(day)
  const ok = Number.isInteger(d) && d >= 1 && d <= 28 && reason.trim().length >= 10
  const send = async () => {
    setBusy(true); setError(null)
    try { onDone(await requestDueDateChange(loan.id, d, reason.trim())) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const fe = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title="Change the EMI due date" onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} disabled={!ok} onClick={send}>Send for approval</Button></>}>
      <div className="space-y-4 text-[13px]">
        <p className="text-brand-slate">Allowed on an active (or restructured) loan with nothing overdue. The first instalment after the change carries the interest for the days moved; a fee may apply as per the schedule of charges.</p>
        <FormField label="New EMI day of the month" name="newEmiDay" as="select" required value={day} onChange={(e) => setDay(e.target.value)} error={fe.newEmiDay}
          options={Array.from({ length: 28 }, (_, i) => ({ code: String(i + 1), label: String(i + 1) }))} />
        <FormField label="Reason" name="reason" required error={fe.reason} hint={`${reason.trim().length}/500 · at least 10 characters`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Salary date moved to the 10th" />
        </FormField>
        {error && !Object.keys(fe).length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

/** EMI due-date change requests (maker-checker). */
function DueDateSection({ loan, onChange }) {
  const { user, can } = useAuth()
  const who = useUserNames()
  const list = useAsync(() => listDueDateChanges(loan.id), [loan.id])
  const [modal, setModal] = useState(null)
  const [notice, setNotice] = useState(null)
  const canRequest = can('LMS_DUE_DATE:REQUEST') && ['ACTIVE', 'RESTRUCTURED'].includes(loan.status)
  const canApprove = can('LMS_DUE_DATE:APPROVE')
  const rows = list.data ?? []
  const pending = rows.some((r) => r.status === 'REQUESTED')

  return (
    <section className="p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[13.5px] font-semibold">EMI due-date change</h3>
        {canRequest && !pending && <Button size="sm" variant="secondary" onClick={() => { setNotice(null); setModal({ kind: 'request' }) }}>Request change</Button>}
      </div>
      {notice && <div className="mb-3"><Alert tone="success">{notice}</Alert></div>}
      {list.loading && !list.data ? <Loader /> : list.error ? <Alert error={list.error} /> : !rows.length ? <p className="text-[13px] text-brand-dim">No due-date changes.</p> : (
        <div className="overflow-x-auto">
          <table className="se-table w-full" data-testid="due-date-changes">
            <thead className="bg-brand-bg/60"><tr><th>#</th><th>EMI day</th><th>Next due</th><th className="!text-right">Interest adj.</th><th>Maturity</th><th>Reason</th><th>Requested</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="text-brand-dim">{r.id}</td>
                  <td>{r.oldEmiDay} → <b>{r.newEmiDay}</b></td>
                  <td>{formatDate(r.oldNextDue)} → <b>{formatDate(r.newNextDue)}</b><p className="text-[11px] text-brand-dim">{r.shiftDays > 0 ? '+' : ''}{r.shiftDays} days</p></td>
                  <td className="text-right">{formatInr(r.adjustment)}<p className="text-[11px] text-brand-dim">1st instalment {formatInr(r.firstInstalment)}</p></td>
                  <td>{formatDate(r.oldMaturity)} → {formatDate(r.newMaturity)}</td>
                  <td className="!whitespace-normal max-w-[220px] text-[12.5px]">{r.reason}</td>
                  <td>{who(r.requestedBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(r.requestedAt)}</p></td>
                  <td>
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${REQUEST_STYLE[r.status]}`}>{REQUEST_LABEL[r.status] ?? r.status}</span>
                    {r.decidedBy && <p className="mt-1 text-[11.5px] text-brand-dim">by {who(r.decidedBy)}{r.remarks ? `: “${r.remarks}”` : ''}</p>}
                  </td>
                  <td className="text-right">
                    {r.status === 'REQUESTED' && (canApprove && r.requestedBy !== user?.id
                      ? <Button size="sm" onClick={() => setModal({ kind: 'decide', item: r })}>Decide</Button>
                      : <span className="text-[12px] text-brand-dim">{r.requestedBy === user?.id ? 'Another user must decide' : 'Waiting for approval'}</span>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {modal?.kind === 'request' && <DueDateRequestModal loan={loan} onClose={() => setModal(null)}
        onDone={(r) => { setModal(null); setNotice(`Request #${r.id} sent: EMI day ${r.oldEmiDay} → ${r.newEmiDay}, next due ${formatDate(r.newNextDue)}. A sanctioning authority must approve it.`); list.reload() }} />}
      {modal?.kind === 'decide' && (
        <DecisionModal title={`Due-date change #${modal.item.id}`}
          summary={<p>EMI day {modal.item.oldEmiDay} → <b>{modal.item.newEmiDay}</b>, next due {formatDate(modal.item.newNextDue)}, interest adjustment {formatInr(modal.item.adjustment)} (requested by {who(modal.item.requestedBy)}): “{modal.item.reason}”</p>}
          approveNote="Approving re-plans on today's position, writes a new schedule version and levies the due-date change fee if the product has one."
          decide={(action, remarks) => decideDueDateChange(loan.id, modal.item.id, action, remarks)} onClose={() => setModal(null)}
          onDone={(r) => { setModal(null); setNotice(`Request #${r.id} ${r.status === 'APPROVED' ? 'approved: new schedule in force' : 'rejected'}.`); list.reload(); if (r.status === 'APPROVED') onChange() }} />
      )}
    </section>
  )
}

function RateDueDateTab({ loan, onChange }) {
  return <div><RoiResetSection loan={loan} onChange={onChange} /><DueDateSection loan={loan} onChange={onChange} /></div>
}

export default RateDueDateTab
