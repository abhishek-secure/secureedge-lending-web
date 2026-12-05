import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import PageHeader from '../../../components/ui/PageHeader'
import { formatInr } from '../../../services/format'
import { calculateEmi } from '../../los/applications/services/applicationService'

/** Reducing-balance EMI (Blueprint 10.1), calculated by the server so UI and back office always agree. */
function EmiCalculatorPage() {
  const [form, setForm] = useState({ principal: '500000', annualRatePercent: '11.5', tenureMonths: '36' })
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const calc = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      setResult(await calculateEmi({ principal: Number(form.principal), annualRatePercent: Number(form.annualRatePercent),
        tenureMonths: Number(form.tenureMonths) }))
    } catch (err) {
      setError(err); setResult(null)
    } finally {
      setBusy(false)
    }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const fe = error?.fieldErrors?.() ?? {}
  const interestShare = result ? Math.round((result.totalInterest / result.totalPayable) * 100) : 0

  return (
    <>
      <PageHeader title="EMI Calculator" subtitle="Reducing-balance EMI. Indicative only; the KFS shows the final APR." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Inputs">
          <form onSubmit={calc} className="space-y-4">
            <FormField label="Loan amount (₹)" name="principal" type="number" value={form.principal} onChange={set('principal')} error={fe.principal} />
            <FormField label="Interest rate (% p.a.)" name="annualRatePercent" type="number" step="0.01" value={form.annualRatePercent} onChange={set('annualRatePercent')} error={fe.annualRatePercent} />
            <FormField label="Tenure (months)" name="tenureMonths" type="number" value={form.tenureMonths} onChange={set('tenureMonths')} error={fe.tenureMonths} />
            {error && !error.errors.length && <Alert error={error} />}
            <Button type="submit" loading={busy} className="w-full">Calculate</Button>
          </form>
        </Card>
        <Card title="Result">
          {!result ? <p className="text-[13px] text-brand-dim">Enter values and press Calculate.</p> : (
            <div>
              <p className="text-[12.5px] text-brand-dim">Monthly EMI</p>
              <p className="text-[34px] font-bold text-brand-red">{formatInr(result.emi)}</p>
              <div className="mt-5 h-3 overflow-hidden rounded-full bg-brand-blueSoft" aria-hidden="true">
                <div className="h-full bg-brand-red" style={{ width: `${interestShare}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[13.5px]">
                <dt className="text-brand-dim">Principal</dt><dd className="text-right">{formatInr(form.principal)}</dd>
                <dt className="flex items-center gap-2 text-brand-dim"><span className="h-2.5 w-2.5 rounded-full bg-brand-red" />Total interest</dt>
                <dd className="text-right">{formatInr(result.totalInterest)}</dd>
                <dt className="font-semibold">Total payable</dt><dd className="text-right font-semibold">{formatInr(result.totalPayable)}</dd>
              </dl>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}

export default EmiCalculatorPage
