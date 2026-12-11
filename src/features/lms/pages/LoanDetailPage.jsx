import { Banknote, Receipt } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatInr, humanize } from '../../../services/format'
import LoanStatusBadge from '../components/LoanStatusBadge'
import AssetClassBadge from '../components/AssetClassBadge'
import ServicingCard from '../components/ServicingCard'
import ClosurePanel from '../components/ClosurePanel'
import CreditActionsCard from '../components/CreditActionsCard'
import CommunicationTab from '../../communication/CommunicationTab'
import ChargesTab from '../charges/ChargesTab'
import DocumentIssuesTab from '../charges/DocumentIssuesTab'
import RateDueDateTab from '../servicing/RateDueDateTab'
import RecomputeTab from '../servicing/RecomputeTab'
import { loanDocument } from '../../reports/reportService'
import { approveReversal, getLedger, getLoan, getModifications, getNach, getReceipts, getSchedule, newKey, postReceipt, requestDisbursal, requestReversal } from '../lmsService'

const TABS = ['Schedule', 'Receipts', 'Charges', 'Rate & due date', 'NACH', 'Statement', 'Modifications', 'Recompute', 'Documents issued', 'Disbursals', 'DPD history', 'Communication']

/** Loan 360 (Blueprint 9.3 GET /loan-accounts/{id}): balances, dues, disbursal, receipts, schedule, ledger. */
function LoanDetailPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const loan = useAsync(() => getLoan(id), [id])
  const [tab, setTab] = useState('Schedule')
  const [notice, setNotice] = useState(null)
  if (loan.loading && !loan.data) return <Loader />
  if (loan.error) return <Alert error={loan.error} />
  const { loan: l, balances: b, openDues, disbursals, dpdHistory } = loan.data
  const reload = async (msg) => { loan.setData(await getLoan(id)); if (msg) setNotice(msg) }
  return (
    <>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">{l.loanNo} <LoanStatusBadge status={l.status} />
        {l.status !== 'CLOSED' && <AssetClassBadge assetClass={l.assetClass} npaDate={l.npaDate} />}
        {l.dpd > 0 && <span className="rounded-full bg-brand-redSoft px-2.5 py-0.5 text-[12px] font-bold text-brand-redDark">DPD {l.dpd}</span>}</span>}
        subtitle={<>{l.productCode} · {formatInr(l.sanctionedAmount, { decimals: false })} @ {Number(l.roi).toFixed(2)}% · {l.tenureMonths} months · EMI {formatInr(l.emi)} ·{' '}
          <Link className="text-brand-blue hover:underline" to={`/los/applications/${l.applicationId}`}>application</Link></>} />
      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}
      <div className="mb-3 flex gap-2" data-testid="loan-docs">
        <Button size="sm" variant="secondary" onClick={() => loanDocument(l.id, 'SOA').catch(() => {})}>Statement of account (PDF)</Button>
        <Button size="sm" variant="secondary" onClick={() => loanDocument(l.id, 'INTEREST_CERTIFICATE').catch(() => {})}>Interest certificate (this FY)</Button>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="balances">
        {[['Principal outstanding', b.principalOutstanding], ['Principal due', b.principalDue], ['Interest due', b.interestDue],
          ['Charges due', b.chargesDue], ['Total overdue', b.totalOverdue], ['Excess held', b.excess]].map(([k, v]) => (
          <div key={k} className="se-card px-4 py-3"><p className="text-[11.5px] text-brand-dim">{k}</p><p className="text-[16px] font-bold">{formatInr(v)}</p></div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {can('LMS_DISBURSAL:CREATE') && ['CREATED', 'PARTIALLY_DISBURSED'].includes(l.status) &&
          <DisburseCard loan={l} disbursals={disbursals} onDone={reload} />}
        {can('LMS_RECEIPT:CREATE') && ['ACTIVE', 'OVERDUE', 'NPA', 'RESTRUCTURED', 'WRITTEN_OFF'].includes(l.status) &&
          <ReceiptCard loanId={l.id} openDues={openDues} onDone={reload} />}
        {(can('LMS_SERVICING:QUOTE') || can('LMS_SERVICING:PREPAY')) && ['ACTIVE', 'OVERDUE', 'NPA', 'RESTRUCTURED'].includes(l.status) &&
          <ServicingCard loan={l} onDone={reload} />}
        {l.status === 'CLOSED' && <ClosurePanel loanId={l.id} />}
        {(can('LMS_RESTRUCTURE:REQUEST') || can('LMS_RESTRUCTURE:APPROVE') || can('LMS_NPA:REQUEST') || can('LMS_NPA:APPROVE'))
          && ['ACTIVE', 'OVERDUE', 'NPA', 'RESTRUCTURED'].includes(l.status) && <CreditActionsCard loan={l} onDone={reload} />}
      </div>
      <Card className="mt-4" bodyClassName="p-0">
        <div className="flex gap-1 border-b border-brand-border px-3" role="tablist">
          {TABS.filter((t) => t !== 'Communication' || can('COMMUNICATION:VIEW')).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`px-3 py-2.5 text-[13px] font-semibold ${tab === t ? 'border-b-2 border-brand-red text-brand-red' : 'text-brand-slate'}`}>{t}</button>)}
        </div>
        {tab === 'Schedule' && <ScheduleTab id={l.id} key={`s-${loan.data.balances.principalOutstanding}`} />}
        {tab === 'Receipts' && <ReceiptsTab id={l.id} onChange={reload} />}
        {tab === 'Charges' && <ChargesTab loan={l} onChange={() => reload()} />}
        {tab === 'Rate & due date' && <RateDueDateTab loan={l} onChange={() => reload()} />}
        {tab === 'NACH' && <NachTab id={l.id} />}
        {tab === 'Recompute' && <RecomputeTab loan={l} onChange={() => reload()} />}
        {tab === 'Documents issued' && <DocumentIssuesTab loan={l} onChange={() => reload()} />}
        {tab === 'Statement' && <LedgerTab id={l.id} />}
        {tab === 'Modifications' && <ModificationsTab id={l.id} />}
        {tab === 'Disbursals' && <SimpleTable rows={disbursals} cols={['tranche_no', 'amount', 'mode', 'status', 'utr', 'value_date', 'failure_reason']} />}
        {tab === 'DPD history' && <SimpleTable rows={dpdHistory} cols={['business_date', 'dpd', 'bucket', 'overdue_amount']} />}
        {tab === 'Communication' && <CommunicationTab loanId={l.id} />}
      </Card>
    </>
  )
}

function DisburseCard({ loan, disbursals, onDone }) {
  const [mode, setMode] = useState('NEFT')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const key = useRef(null)
  const inFlight = disbursals.some((d) => d.status === 'INITIATED')
  const submit = async () => {
    setBusy(true); setError(null)
    key.current = key.current ?? newKey('DSB') // same key if the user retries after a network error
    try {
      await requestDisbursal(loan.id, { mode }, key.current)
      for (let i = 0; i < 20; i++) { // payout runs through the CBS outbox - wait for the result
        await new Promise((r) => setTimeout(r, 1500))
        const fresh = await getLoan(loan.id)
        const last = fresh.disbursals[fresh.disbursals.length - 1]
        if (last && last.status !== 'INITIATED') {
          key.current = null
          await onDone(last.status === 'SUCCESS' ? `Disbursed. UTR ${last.utr}.` : `Disbursal failed: ${last.failure_reason}`)
          return
        }
      }
      await onDone('Disbursal sent to CBS - still processing; refresh shortly.')
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const net = Number(loan.sanctionedAmount) - Number(loan.disbursedAmount) - (Number(loan.disbursedAmount) === 0 ? Number(loan.processingFee) + Number(loan.feeGst) : 0)
  return (
    <Card title={<span className="flex items-center gap-2"><Banknote size={18} className="text-brand-red" />Disburse</span>}>
      <p className="mb-3 text-[12.5px] text-brand-slate">Undisbursed {formatInr(Number(loan.sanctionedAmount) - Number(loan.disbursedAmount))} · net credit to the borrower&apos;s verified account <b>{formatInr(net)}</b>
        {Number(loan.disbursedAmount) === 0 && <> (processing fee {formatInr(loan.processingFee)} + GST {formatInr(loan.feeGst)} deducted)</>}. The account is re-verified before payout.</p>
      <div className="flex items-end gap-2">
        <FormField label="Mode" name="dsbMode" as="select" value={mode} onChange={(e) => setMode(e.target.value)}
          options={['NEFT', 'IMPS', 'RTGS', 'CBS_CREDIT'].map((m) => ({ code: m, label: humanize(m) }))} />
        <Button loading={busy} disabled={inFlight} onClick={submit}>{inFlight ? 'In progress…' : 'Disburse full amount'}</Button>
      </div>
      {error && <div className="mt-3"><Alert error={error} /></div>}
    </Card>
  )
}

function ReceiptCard({ loanId, openDues, onDone }) {
  const [f, setF] = useState({ amount: '', mode: 'CASH', externalRef: '', valueDate: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [last, setLast] = useState(null)
  const key = useRef(null)
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); key.current = null }
  const due = openDues.reduce((s, d) => s + Number(d.interestOutstanding) + Number(d.principalOutstanding), 0)
  return (
    <Card title={<span className="flex items-center gap-2"><Receipt size={18} className="text-brand-red" />Post receipt</span>}>
      <p className="mb-3 text-[12.5px] text-brand-slate">Open dues {formatInr(due)} across {openDues.length} instalment(s). Applied: charges → overdue interest → overdue principal → current interest → current principal → excess.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Amount (₹)" name="rcpAmount" type="number" value={f.amount} onChange={set('amount')} />
        <FormField label="Mode" name="rcpMode" as="select" value={f.mode} onChange={set('mode')} options={['CASH', 'CHEQUE', 'NEFT', 'UPI', 'ONLINE'].map((m) => ({ code: m, label: m }))} />
        <FormField label="Reference (UTR / cheque no.)" name="rcpRef" value={f.externalRef} onChange={set('externalRef')} />
        <FormField label="Value date (blank = today)" name="rcpDate" type="date" value={f.valueDate} onChange={set('valueDate')} />
      </div>
      {error && <div className="mt-3"><Alert error={error} /></div>}
      {last && <div className="mt-3 rounded-lg bg-brand-bg px-3 py-2 text-[12px]" data-testid="receipt-result"><b>{last.receiptNo}</b> · {last.allocations.map((a) =>
        `${humanize(a.bucket)} ${a.component.toLowerCase()}${a.ref ? ` #${a.ref}` : ''} ${formatInr(a.amount)}`).join(' · ')}</div>}
      <Button className="mt-3" loading={busy} disabled={!(Number(f.amount) > 0)} onClick={async () => {
        setBusy(true); setError(null)
        key.current = key.current ?? newKey('RCP')
        try {
          const r = await postReceipt(loanId, { amount: Number(f.amount), mode: f.mode, externalRef: f.externalRef || null, valueDate: f.valueDate || null }, key.current)
          setLast(r); key.current = null; setF({ amount: '', mode: f.mode, externalRef: '', valueDate: '' })
          await onDone(`Receipt ${r.receiptNo} posted.`)
        } catch (e) { setError(e) } finally { setBusy(false) }
      }}>Post receipt</Button>
    </Card>
  )
}

function ScheduleTab({ id }) {
  const { data, loading, error } = useAsync(() => getSchedule(id), [id])
  if (loading) return <Loader />
  if (error) return <div className="p-4"><Alert error={error} /></div>
  if (!data.length) return <p className="p-4 text-[12.5px] text-brand-dim">The schedule is generated on full disbursal.</p>
  return (
    <div className="max-h-[480px] overflow-auto">
      <table className="se-table w-full" data-testid="schedule-table">
        <thead className="sticky top-0 bg-brand-bg"><tr><th>#</th><th>Due</th><th className="!text-right">Opening</th><th className="!text-right">Interest</th><th className="!text-right">Principal</th><th className="!text-right">EMI</th><th className="!text-right">Closing</th><th>Status</th></tr></thead>
        <tbody className="divide-y divide-brand-border">
          {data.map((r) => (
            <tr key={r.installment_no}>
              <td>{r.installment_no}</td><td>{formatDate(r.due_date)}</td>
              <td className="text-right">{formatInr(r.opening_principal)}</td><td className="text-right">{formatInr(r.interest)}</td>
              <td className="text-right">{formatInr(r.principal)}</td><td className="text-right font-semibold">{formatInr(r.emi)}</td>
              <td className="text-right">{formatInr(r.closing_principal)}</td><td>{humanize(r.status)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ReceiptsTab({ id, onChange }) {
  const { can } = useAuth()
  const r = useAsync(() => getReceipts(id), [id])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  if (r.loading && !r.data) return <Loader />
  if (r.error) return <div className="p-4"><Alert error={r.error} /></div>
  const act = async (key, fn, msg) => {
    setBusy(key); setError(null)
    try { r.setData(await fn()); await onChange(msg) } catch (e) { setError(e) } finally { setBusy(null) }
  }
  if (!r.data.length) return <p className="p-4 text-[12.5px] text-brand-dim">No receipts yet.</p>
  return (
    <div className="overflow-x-auto">
      {error && <div className="p-3"><Alert error={error} /></div>}
      <table className="se-table w-full" data-testid="receipts-table">
        <thead className="bg-brand-bg/60"><tr><th>Receipt</th><th>Mode</th><th className="!text-right">Amount</th><th>Value date</th><th>Reference</th><th>Status</th><th /></tr></thead>
        <tbody className="divide-y divide-brand-border">
          {r.data.map((x) => (
            <tr key={x.id}>
              <td className="font-mono text-[12px]">{x.receipt_no}</td><td>{x.mode}</td><td className="text-right">{formatInr(x.amount)}</td>
              <td>{formatDate(x.value_date)}</td><td>{x.external_ref ?? '—'}</td>
              <td>{humanize(x.status)}{x.reversal_status === 'REQUESTED' && <span className="ml-1 text-[11.5px] text-brand-orange">(reversal requested: {x.reversal_reason})</span>}</td>
              <td className="text-right">
                {x.status === 'SUCCESS' && !x.reversal_status && can('LMS_RECEIPT:REVERSE_REQUEST') && (
                  <Button size="sm" variant="ghost" loading={busy === `q${x.id}`} onClick={() => {
                    const reason = window.prompt('Reason for reversal (min 5 characters)')
                    if (reason && reason.trim().length >= 5) act(`q${x.id}`, () => requestReversal(id, x.id, reason.trim()), 'Reversal requested - awaiting a checker.')
                  }}>Request reversal</Button>)}
                {x.reversal_status === 'REQUESTED' && can('LMS_RECEIPT:REVERSE_APPROVE') && (
                  <Button size="sm" variant="danger" loading={busy === `a${x.id}`}
                    onClick={() => act(`a${x.id}`, () => approveReversal(id, x.id), `Receipt ${x.receipt_no} reversed.`)}>Approve reversal</Button>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function NachTab({ id }) {
  const { data, loading, error } = useAsync(() => getNach(id), [id])
  if (loading) return <Loader />
  if (error) return <div className="p-4"><Alert error={error} /></div>
  return <SimpleTable rows={data} cols={['installment_no', 'attempt', 'mandate_type', 'amount', 'presentation_date', 'status', 'return_reason', 'utr']} />
}

function ModificationsTab({ id }) {
  const { data, loading, error } = useAsync(() => getModifications(id), [id])
  if (loading) return <Loader />
  if (error) return <div className="p-4"><Alert error={error} /></div>
  return <SimpleTable rows={data} cols={['effective_date', 'type', 'amount', 'old_emi', 'new_emi', 'old_tenure', 'new_tenure', 'reference']} money={['amount', 'old_emi', 'new_emi']} />
}

function LedgerTab({ id }) {
  const { data, loading, error } = useAsync(() => getLedger(id), [id])
  if (loading) return <Loader />
  if (error) return <div className="p-4"><Alert error={error} /></div>
  return <SimpleTable rows={data} cols={['value_date', 'txn_type', 'component', 'dr_cr', 'amount', 'ref_no', 'txn_no']} money={['amount']} />
}

function SimpleTable({ rows, cols, money = ['amount', 'overdue_amount'] }) {
  if (!rows?.length) return <p className="p-4 text-[12.5px] text-brand-dim">Nothing yet.</p>
  return (
    <div className="max-h-[480px] overflow-auto">
      <table className="se-table w-full">
        <thead className="sticky top-0 bg-brand-bg"><tr>{cols.map((c) => <th key={c}>{humanize(c)}</th>)}</tr></thead>
        <tbody className="divide-y divide-brand-border">
          {rows.map((r, i) => <tr key={r.id ?? i}>{cols.map((c) => <td key={c} className={money.includes(c) ? 'text-right' : ''}>
            {r[c] == null ? '—' : money.includes(c) ? formatInr(r[c]) : /date/.test(c) ? formatDate(r[c]) : String(r[c])}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

export default LoanDetailPage
