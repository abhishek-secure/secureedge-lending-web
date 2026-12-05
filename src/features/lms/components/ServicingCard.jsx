import { Calculator, FileDown, PiggyBank } from 'lucide-react'
import { useRef, useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import { useAuth } from '../../../context/AuthContext'
import { formatDate, formatInr } from '../../../services/format'
import { foreclose, foreclosureQuote, newKey, prepay } from '../lmsService'

/** Part-prepayment and foreclosure (Blueprint 5.1.6, 10.10). */
function ServicingCard({ loan, onDone }) {
  const { can } = useAuth()
  const [quote, setQuote] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [pre, setPre] = useState({ amount: '', option: 'REDUCE_EMI' })
  const [fc, setFc] = useState({ mode: 'NEFT', externalRef: '' })
  const preKey = useRef(null)
  const fcKey = useRef(null)
  const run = async (k, fn) => { setBusy(k); setError(null); try { await fn() } catch (e) { setError(e) } finally { setBusy(null) } }
  return (
    <Card title={<span className="flex items-center gap-2"><PiggyBank size={18} className="text-brand-red" />Prepay / foreclose</span>}>
      {error && <div className="mb-3"><Alert error={error} /></div>}
      {can('LMS_SERVICING:PREPAY') && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3" data-testid="prepay-form">
          <FormField label="Part-prepayment (₹)" name="preAmount" type="number" value={pre.amount} onChange={(e) => { setPre({ ...pre, amount: e.target.value }); preKey.current = null }} />
          <FormField label="Then" name="preOption" as="select" value={pre.option} onChange={(e) => setPre({ ...pre, option: e.target.value })}
            options={[{ code: 'REDUCE_EMI', label: 'Reduce EMI' }, { code: 'REDUCE_TENURE', label: 'Reduce tenure' }]} />
          <div className="flex items-end"><Button loading={busy === 'pre'} disabled={!(Number(pre.amount) > 0)} onClick={() => run('pre', async () => {
            preKey.current = preKey.current ?? newKey('PRE')
            const r = await prepay(loan.id, { amount: Number(pre.amount), option: pre.option }, preKey.current)
            preKey.current = null
            await onDone(`Prepaid ${formatInr(r.principalReduced)} (charges ${formatInr(r.charge)}). New EMI ${formatInr(r.newEmi)} for ${r.remainingInstallments} instalments.`)
          })}>Prepay</Button></div>
        </div>
      )}
      {can('LMS_SERVICING:QUOTE') && (
        <Button variant="secondary" icon={Calculator} loading={busy === 'q'} onClick={() => run('q', async () => { setQuote(await foreclosureQuote(loan.id)); fcKey.current = null })}>Foreclosure quote for today</Button>
      )}
      {quote && (
        <div className="mt-3 rounded-lg bg-brand-bg p-3 text-[12.5px]" data-testid="fc-quote">
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            <dt>Principal outstanding</dt><dd className="text-right">{formatInr(quote.principal)}</dd>
            <dt>Dues + charges</dt><dd className="text-right">{formatInr(Number(quote.dues) + Number(quote.charges))}</dd>
            <dt>Interest for {quote.interest_days} days</dt><dd className="text-right">{formatInr(quote.broken_interest)}</dd>
            <dt>Foreclosure charge + GST{quote.charge_waived && ' (waived: floating rate, RBI)'}</dt>
            <dd className="text-right">{formatInr(Number(quote.foreclosure_charge) + Number(quote.foreclosure_gst))}</dd>
            <dt>Less excess held</dt><dd className="text-right">−{formatInr(quote.excess)}</dd>
            <dt className="font-bold">Total to close today ({formatDate(quote.quote_date)})</dt><dd className="text-right text-[15px] font-bold text-brand-red">{formatInr(quote.total)}</dd>
          </dl>
          {can('LMS_SERVICING:FORECLOSE') && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <FormField label="Mode" name="fcMode" as="select" value={fc.mode} onChange={(e) => setFc({ ...fc, mode: e.target.value })}
                options={['NEFT', 'CHEQUE', 'CASH', 'UPI'].map((m) => ({ code: m, label: m }))} />
              <FormField label="Reference" name="fcRef" value={fc.externalRef} onChange={(e) => setFc({ ...fc, externalRef: e.target.value })} />
              <Button variant="danger" icon={FileDown} loading={busy === 'fc'} onClick={() => run('fc', async () => {
                fcKey.current = fcKey.current ?? newKey('FCL')
                await foreclose(loan.id, { quoteId: quote.id, amount: Number(quote.total), mode: fc.mode, externalRef: fc.externalRef || null }, fcKey.current)
                await onDone('Loan foreclosed and closed. NOC issued.')
              })}>Receive {formatInr(quote.total)} and close</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

export default ServicingCard
