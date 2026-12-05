import { Clock, Phone } from 'lucide-react'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Loader from '../../components/ui/Loader'
import PageHeader from '../../components/ui/PageHeader'
import { useAuth } from '../../context/AuthContext'
import { useAsync } from '../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../services/format'
import { newKey } from '../lms/lmsService'
import { agents, fieldReceipt, getCase, logActivity, reassignCase } from './collectionService'

/** Collection case: borrower contact (assigned agent only), dues, activity log, actions within RBI guardrails. */
function CaseDetailPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const c = useAsync(() => getCase(id), [id])
  const [notice, setNotice] = useState(null)
  if (c.loading && !c.data) return <Loader />
  if (c.error) return <Alert error={c.error} />
  const d = c.data
  const b = d.balances
  const refresh = async (msg) => { c.setData(await getCase(id)); setNotice(msg) }
  return (
    <>
      <PageHeader title={<span className="flex items-center gap-3">{d.loanNo}
        <span className="rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[12px] font-bold text-[#B7791F]">DPD {d.dpd} · {d.bucket} · {d.channel}</span>
        {d.status === 'CLOSED' && <span className="rounded-full bg-brand-greenSoft px-2.5 py-0.5 text-[12px] font-bold text-brand-green">Closed · {humanize(d.close_reason)}</span>}</span>}
        subtitle={<>Agent: {d.agentName ?? 'unassigned'} · EMI {formatInr(d.emi)}</>} />
      {notice && <div className="mb-3"><Alert tone="success">{notice}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Borrower">
          <p className="text-[14px] font-semibold">{d.borrowerName}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[13px]" data-testid="borrower-mobile"><Phone size={14} />{d.borrowerMobile}</p>
          <p className="mt-3 text-[12.5px]">Total overdue <b className="text-brand-redDark">{formatInr(b.totalOverdue)}</b> · charges {formatInr(b.chargesDue)}</p>
          <p className="mt-2 text-[11.5px] text-brand-dim">Contact details are shown for this case only; every view is recorded.</p>
        </Card>
        {d.status === 'OPEN' && can('LMS_COLLECTION:WORK') && <ActionCard d={d} onDone={refresh} />}
        {d.status === 'OPEN' && can('LMS_COLLECTION:MANAGE') && <ReassignCard caseId={d.id} current={d.assigned_agent} onDone={refresh} />}
      </div>
      <Card title="Activity" className="mt-4" bodyClassName="p-0">
        <ul className="divide-y divide-brand-border" data-testid="activities">
          {d.activities.map((a) => (
            <li key={a.id} className="px-5 py-2.5 text-[12.5px]">
              <b>{humanize(a.type)}</b>{a.outcome && <> · {humanize(a.outcome)}</>}
              {a.type === 'PTP' && <> · promised {formatInr(a.ptp_amount)} by {formatDate(a.ptp_date)} · <b className={a.ptp_status === 'BROKEN' ? 'text-brand-redDark' : ''}>{humanize(a.ptp_status)}</b></>}
              {a.remarks && <span className="text-brand-slate"> — {a.remarks}</span>}
              <span className="float-right text-brand-dim">{formatDateTime(a.at)}</span>
            </li>
          ))}
          {!d.activities.length && <li className="px-5 py-3 text-[12.5px] text-brand-dim">No activity yet.</li>}
        </ul>
      </Card>
    </>
  )
}

function ActionCard({ d, onDone }) {
  const [f, setF] = useState({ type: 'CALL', outcome: 'CONTACTED', remarks: '', ptpDate: '', ptpAmount: '' })
  const [amt, setAmt] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const key = useRef(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const closed = !d.windowOpen
  return (
    <Card title="Log contact" className="lg:col-span-1">
      {closed && <div className="mb-3"><Alert tone="info"><span className="inline-flex items-center gap-1"><Clock size={14} />Calls, visits and promises are allowed only 08:00-19:00 IST (RBI recovery conduct).</span></Alert></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Type" name="actType" as="select" value={f.type} onChange={set('type')}
          options={[{ code: 'CALL', label: 'Call' }, { code: 'VISIT', label: 'Visit' }, { code: 'PTP', label: 'Promise to pay' }, { code: 'NOTE', label: 'Note' }]} />
        <FormField label="Outcome" name="actOutcome" as="select" value={f.outcome} onChange={set('outcome')}
          options={['CONTACTED', 'NO_ANSWER', 'WRONG_NUMBER', 'PROMISED', 'REFUSED', 'DISPUTE'].map((o) => ({ code: o, label: humanize(o) }))} />
        {f.type === 'PTP' && <>
          <FormField label="Promised date" name="ptpDate" type="date" value={f.ptpDate} onChange={set('ptpDate')} />
          <FormField label="Amount (₹)" name="ptpAmount" type="number" value={f.ptpAmount} onChange={set('ptpAmount')} />
        </>}
        <FormField label="Remarks" name="actRemarks" className="sm:col-span-2" value={f.remarks} onChange={set('remarks')} />
      </div>
      {error && <div className="mt-3"><Alert error={error} /></div>}
      <Button className="mt-3" loading={busy === 'a'} disabled={closed && f.type !== 'NOTE'} onClick={async () => {
        setBusy('a'); setError(null)
        try {
          await logActivity(d.id, { type: f.type, outcome: f.outcome, remarks: f.remarks || null, ptpDate: f.ptpDate || null,
            ptpAmount: f.ptpAmount ? Number(f.ptpAmount) : null })
          await onDone(`${humanize(f.type)} recorded.`)
        } catch (e) { setError(e) } finally { setBusy(null) }
      }}>Save</Button>
      <div className="mt-4 flex items-end gap-2 border-t border-brand-border pt-3">
        <FormField label="Field collection (₹, cash)" name="fieldAmt" type="number" value={amt} onChange={(e) => { setAmt(e.target.value); key.current = null }} />
        <Button variant="secondary" loading={busy === 'r'} disabled={closed || !(Number(amt) > 0)} onClick={async () => {
          setBusy('r'); setError(null); key.current = key.current ?? newKey('FLD')
          try { const r = await fieldReceipt(d.id, { amount: Number(amt), mode: 'CASH' }, key.current); key.current = null; setAmt(''); await onDone(`Receipt ${r.receiptNo} issued.`) } catch (e) { setError(e) } finally { setBusy(null) }
        }}>Collect</Button>
      </div>
    </Card>
  )
}

function ReassignCard({ caseId, current, onDone }) {
  const list = useAsync(() => agents(), [])
  const [agent, setAgent] = useState('')
  const [error, setError] = useState(null)
  return (
    <Card title="Reassign">
      {list.data && <FormField label="Agent" name="reassignAgent" as="select" value={agent} onChange={(e) => setAgent(e.target.value)}
        options={[{ code: '', label: 'Select…' }, ...list.data.filter((a) => a.id !== current).map((a) => ({ code: String(a.id), label: `${a.name} (${a.openCases} open)` }))]} />}
      {error && <div className="mt-2"><Alert error={error} /></div>}
      <Button className="mt-3" variant="secondary" disabled={!agent} onClick={async () => {
        setError(null)
        try { await reassignCase(caseId, Number(agent)); await onDone('Case reassigned.') } catch (e) { setError(e) }
      }}>Reassign</Button>
    </Card>
  )
}

export default CaseDetailPage
