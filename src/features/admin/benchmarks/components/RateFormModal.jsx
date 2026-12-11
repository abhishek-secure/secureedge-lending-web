import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatDate } from '../../../../services/format'
import { CODE_PATTERN, COMMON_BENCHMARKS, createRate, formatRate, RATE_MAX, RATE_PATTERN, REMARKS_MAX, summarise, todayIso } from '../services/benchmarkService'

/**
 * Enter a new benchmark rate (maker). It stays PENDING until an accounts user approves it.
 * Checks mirror the backend: code [A-Z0-9_]{2,30}, rate above 0 and up to 30 with at most 6 decimals,
 * one PENDING/APPROVED rate per benchmark and date (BMR-102), remarks up to 300.
 */
function RateFormModal({ rates, initialBenchmark, onClose, onCreated }) {
  const [form, setForm] = useState({ benchmark: initialBenchmark ?? '', rate: '', effectiveFrom: todayIso(), remarks: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const set = (k, fn = (v) => v) => (e) => setForm((f) => ({ ...f, [k]: fn(e.target.value) }))
  const code = form.benchmark.trim()
  const rate = Number(form.rate)
  const today = todayIso()
  const known = [...new Set([...rates.map((r) => r.benchmark), ...COMMON_BENCHMARKS])].sort()
  const summary = summarise(rates, today).find((s) => s.benchmark === code)
  const clash = rates.find((r) => r.benchmark === code && r.effectiveFrom === form.effectiveFrom && r.status !== 'REJECTED')

  const problems = [
    code && !CODE_PATTERN.test(code) && 'Benchmark code: 2 to 30 capital letters, digits or underscore (e.g. REPO, TBILL_91D)',
    form.rate !== '' && (!RATE_PATTERN.test(form.rate.trim()) || rate <= 0 || rate > RATE_MAX)
      && `Rate must be above 0 and up to ${RATE_MAX}%, with at most 6 decimals`,
    clash && `${code} already has a ${clash.status === 'PENDING' ? 'pending' : 'approved'} rate (${formatRate(clash.rate)}) from ${formatDate(clash.effectiveFrom)}. Pick another date${clash.status === 'PENDING' ? ' or ask accounts to decide that one first' : ''}.`,
  ].filter(Boolean)
  const complete = code && form.rate !== '' && form.effectiveFrom
  const backDated = form.effectiveFrom && form.effectiveFrom < today
  const change = summary?.current && form.rate !== '' && !problems.length ? Math.round((rate - summary.current.rate) * 100) : null

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const created = await createRate({ benchmark: code, rate: form.rate.trim(), effectiveFrom: form.effectiveFrom, remarks: form.remarks.trim() || null })
      onCreated(created)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title="New benchmark rate" onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || problems.length > 0} onClick={save}>Send for approval</Button></>}>
      <div className="space-y-4">
        <Alert tone="info">The rate is used only after an accounts user approves it. Floating-rate loans then reset to this rate plus their spread.</Alert>
        <FormField label="Benchmark" name="benchmark" required maxLength={30} list="benchmark-codes" value={form.benchmark}
          onChange={set('benchmark', (v) => v.toUpperCase().replace(/[\s-]/g, '_'))} error={fe.benchmark}
          hint="Same code as on the product (e.g. REPO). Pick one or type a new code." />
        <datalist id="benchmark-codes">{known.map((k) => <option key={k} value={k} />)}</datalist>
        {summary && (
          <p className="-mt-2 text-[12px] text-brand-slate">
            In force today: <b>{summary.current ? `${formatRate(summary.current.rate)} from ${formatDate(summary.current.effectiveFrom)}` : 'none approved yet'}</b>
            {summary.upcoming && <> · next: <b>{formatRate(summary.upcoming.rate)}</b> from {formatDate(summary.upcoming.effectiveFrom)}</>}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Rate (% per year)" name="rate" required inputMode="decimal" placeholder="e.g. 6.50" value={form.rate}
            onChange={set('rate')} error={fe.rate}
            hint={change === null ? `Above 0, up to ${RATE_MAX}%` : change === 0 ? 'Same as the rate in force' : `${change > 0 ? '+' : ''}${change} bps vs the rate in force`} />
          <FormField label="Effective from" name="effectiveFrom" type="date" required value={form.effectiveFrom}
            onChange={set('effectiveFrom')} error={fe.effectiveFrom} />
        </div>
        {backDated && !clash && <Alert tone="info">This date is in the past. ROI resets already done are not redone; resets from now on use the latest approved rate in force.</Alert>}
        <FormField label="Remarks" name="remarks" error={fe.remarks} hint={`${form.remarks.length}/${REMARKS_MAX} · optional, e.g. the RBI circular reference`}>
          <textarea id="f-remarks" className="se-input h-auto py-2" rows={2} maxLength={REMARKS_MAX} value={form.remarks} onChange={set('remarks')} />
        </FormField>
        {problems.map((p) => <Alert key={p}>{p}</Alert>)}
        {error && !error.errors?.length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default RateFormModal
