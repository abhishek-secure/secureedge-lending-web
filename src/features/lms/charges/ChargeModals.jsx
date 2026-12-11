import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Modal from '../../../components/ui/Modal'
import { formatInr, humanize } from '../../../services/format'
import { REASON, requestCharge, requestWaiver } from './chargesService'

const ReasonField = ({ value, onChange, error, placeholder }) => (
  <FormField label="Reason" name="reason" required error={error} hint={`${value.trim().length}/${REASON.max} · at least ${REASON.min} characters · shown to the approver`}>
    <textarea id="f-reason" className="se-input h-auto py-2" rows={3} maxLength={REASON.max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
  </FormField>
)

/** Maker: waive all or part of one charge's outstanding (GST is waived in proportion). */
export function WaiverModal({ loanId, charge, onClose, onDone }) {
  const [full, setFull] = useState(true)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const value = Number(amount)
  const amountProblem = !full && amount !== '' && (!(value > 0) || value > charge.outstanding || !/^\d+(\.\d{1,2})?$/.test(amount))
    ? `Enter more than 0 and at most ${formatInr(charge.outstanding)} (2 decimals)` : null
  const ok = reason.trim().length >= REASON.min && (full || (amount !== '' && !amountProblem))

  const send = async () => {
    setBusy(true); setError(null)
    try { onDone(await requestWaiver(loanId, charge.id, full ? null : value, reason.trim())) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const fe = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title={`Waive ${humanize(charge.code).toLowerCase()}`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!ok} onClick={send}>Send for approval</Button></>}>
      <div className="space-y-4 text-[13px]">
        <p>Charge levied {charge.leviedOn}: {formatInr(charge.amount)} + GST {formatInr(charge.gst)}, paid {formatInr(charge.paid)}.
          Outstanding <b>{formatInr(charge.outstanding)}</b>.</p>
        <div className="space-y-2">
          <label className="flex items-center gap-2"><input type="radio" className="accent-brand-red" checked={full} onChange={() => setFull(true)} /> Waive the whole outstanding</label>
          <label className="flex items-center gap-2"><input type="radio" className="accent-brand-red" checked={!full} onChange={() => setFull(false)} /> Waive part of it</label>
        </div>
        {!full && <FormField label="Amount to waive (incl. GST)" name="amount" required inputMode="decimal" value={amount}
          onChange={(e) => setAmount(e.target.value.trim())} error={amountProblem ?? fe.amount} />}
        <ReasonField value={reason} onChange={setReason} error={fe.reason} placeholder="e.g. Bounce caused by bank's NACH error, letter ref 123" />
        <p className="text-[12px] text-brand-dim">Approved by accounts or a sanctioning authority (not you). The waiver is posted on approval.</p>
        {error && !Object.keys(fe).length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

/** Maker: raise a manual charge from the product's schedule of charges. */
export function RaiseChargeModal({ loanId, available, onClose, onDone }) {
  const [code, setCode] = useState('')
  const [base, setBase] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const pick = available.find((a) => a.chargeCode === code)
  const baseOk = !pick?.needsBaseAmount || (Number(base) > 0 && /^\d+(\.\d{1,2})?$/.test(base))
  const ok = pick && baseOk && reason.trim().length >= REASON.min

  const send = async () => {
    setBusy(true); setError(null)
    try { onDone(await requestCharge(loanId, code, pick.needsBaseAmount ? Number(base) : null, reason.trim())) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const fe = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title="Raise a charge" onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!ok} onClick={send}>Send for approval</Button></>}>
      <div className="space-y-4 text-[13px]">
        {!available.length ? <Alert tone="info">No charges can be raised by hand on this loan&apos;s product. They are set up in Administration → Charge types.</Alert> : (
          <>
            <FormField label="Charge" name="chargeCode" as="select" required value={code} onChange={(e) => setCode(e.target.value)} error={fe.chargeCode}
              options={available.map((a) => ({ code: a.chargeCode, label: `${a.name}${a.needsBaseAmount ? ' (percentage)' : ` – ${formatInr(Number(a.amount) + Number(a.gst))} incl. GST`}` }))} />
            {pick?.needsBaseAmount && <FormField label="Amount the percentage applies to" name="baseAmount" required inputMode="decimal" value={base}
              onChange={(e) => setBase(e.target.value.trim())} error={fe.baseAmount} hint="The charge is worked out on this amount by the product's schedule" />}
            {pick && !pick.needsBaseAmount && <p>Charge {formatInr(pick.amount)} + GST {formatInr(pick.gst)} = <b>{formatInr(Number(pick.amount) + Number(pick.gst))}</b></p>}
            <ReasonField value={reason} onChange={setReason} error={fe.reason} placeholder="e.g. Customer asked for a duplicate repayment schedule" />
            <p className="text-[12px] text-brand-dim">The charge is put on the loan only when accounts or a sanctioning authority approves it (not you).</p>
          </>
        )}
        {error && !Object.keys(fe).length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

/** Checker: approve or reject a waiver or a manual charge request. */
export function DecisionModal({ title, summary, approveNote, decide, onClose, onDone }) {
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const go = async (action) => {
    setBusy(action); setError(null)
    try { onDone(await decide(action, remarks.trim())) } catch (e) { setError(e) } finally { setBusy(null) }
  }
  return (
    <Modal open title={title} onClose={onClose} busy={Boolean(busy)}
      footer={<><Button variant="secondary" onClick={onClose} disabled={Boolean(busy)}>Cancel</Button>
        <Button variant="danger" loading={busy === 'REJECT'} disabled={Boolean(busy)} onClick={() => go('REJECT')}>Reject</Button>
        <Button loading={busy === 'APPROVE'} disabled={Boolean(busy)} onClick={() => go('APPROVE')}>Approve</Button></>}>
      <div className="space-y-4 text-[13px]">
        {summary}
        {approveNote && <Alert tone="info">{approveNote}</Alert>}
        <FormField label="Remarks" name="remarks" hint={`${remarks.length}/500 · optional`}>
          <textarea id="f-remarks" className="se-input h-auto py-2" rows={2} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </FormField>
        <Alert error={error} />
      </div>
    </Modal>
  )
}
