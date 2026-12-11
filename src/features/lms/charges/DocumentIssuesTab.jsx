import { FilePlus2 } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Loader from '../../../components/ui/Loader'
import Modal from '../../../components/ui/Modal'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { useUserNames } from '../../../hooks/useUserNames'
import { formatDate, formatInr } from '../../../services/format'
import { loanDocument } from '../../reports/reportService'
import { documentLabel, ISSUE_DOCUMENTS, issueDocument, listDocumentIssues, SERVICED } from './chargesService'

/** Copies of loan documents given to the customer: free within the yearly quota, then charged on the loan. */
function DocumentIssuesTab({ loan, onChange }) {
  const { can } = useAuth()
  const who = useUserNames()
  const closed = loan.status === 'CLOSED'
  const canIssue = can('LMS_DOCUMENT:ISSUE') && (closed || SERVICED.includes(loan.status))
  const list = useAsync(() => listDocumentIssues(loan.id), [loan.id])
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState(null)

  const issued = (i) => {
    setOpen(false)
    setNotice(`${documentLabel(i.documentType)} copy ${i.copyNo} for FY ${i.financialYear} recorded. ${i.free ? 'Free copy' : i.collectAtCounter
      ? `Collect ${formatInr(i.fee)} at the counter` : `${formatInr(i.fee)} charged on the loan`}${i.freePerYear != null ? ` (free copies per year: ${i.freePerYear})` : ''}.`)
    list.reload()
    if (!i.free && !i.collectAtCounter) onChange()
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
        <p className="text-[12.5px] text-brand-slate">Each copy is recorded. Copies beyond the free yearly quota (April–March) are charged as per the schedule of charges.</p>
        {canIssue && <Button size="sm" icon={FilePlus2} onClick={() => { setNotice(null); setOpen(true) }}>Issue a document</Button>}
      </div>
      {notice && <div className="px-4 pt-3"><Alert tone="success">{notice}</Alert></div>}
      <div className="mt-3">
        {list.loading && !list.data ? <Loader /> : list.error ? <div className="p-4"><Alert error={list.error} /></div> : !list.data.length ? (
          <p className="px-4 pb-4 text-[13px] text-brand-dim">No documents issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="document-issues">
              <thead className="bg-brand-bg/60"><tr><th>Issued on</th><th>Document</th><th>FY / copy</th><th>Fee</th><th>Issued by</th><th>Remarks</th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {list.data.map((i) => (
                  <tr key={i.id}>
                    <td>{formatDate(i.issuedOn)}</td>
                    <td>{documentLabel(i.documentType)}</td>
                    <td>{i.financialYear} · copy {i.copyNo}</td>
                    <td>{i.free ? <span className="text-brand-green">Free</span> : <>{formatInr(i.fee)}<p className="text-[11px] text-brand-dim">{i.collectAtCounter ? 'at the counter' : 'charged on the loan'}</p></>}</td>
                    <td>{who(i.issuedBy)}</td>
                    <td className="!whitespace-normal max-w-[260px] text-[12.5px]">{i.remarks || <span className="text-brand-dim">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {open && <IssueModal loan={loan} closed={closed} onClose={() => setOpen(false)} onIssued={issued} />}
    </div>
  )
}

function IssueModal({ loan, closed, onClose, onIssued }) {
  const [type, setType] = useState('')
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const options = ISSUE_DOCUMENTS.filter((d) => d.code !== 'NOC' || closed)

  const issue = async () => {
    setBusy(true); setError(null)
    try {
      const i = await issueDocument(loan.id, type, remarks.trim())
      if (type !== 'NOC' && type !== 'REPAYMENT_SCHEDULE') loanDocument(loan.id, type).catch(() => {})
      onIssued(i)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title="Issue a document to the customer" onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!type} onClick={issue}>Issue</Button></>}>
      <div className="space-y-4 text-[13px]">
        <FormField label="Document" name="documentType" as="select" required value={type} onChange={(e) => setType(e.target.value)}
          options={options.map((d) => ({ code: d.code, label: d.label }))} hint={closed ? 'The loan is closed: a fee beyond the free quota is collected at the counter.' : 'NOC is available once the loan is closed.'} />
        <FormField label="Remarks" name="remarks" hint={`${remarks.length}/300 · optional`}>
          <textarea id="f-remarks" className="se-input h-auto py-2" rows={2} maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Customer asked at the branch for tax filing" />
        </FormField>
        <p className="text-[12px] text-brand-dim">The statement and interest certificate are downloaded for printing after issue. Download the NOC from the Closure section.</p>
        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default DocumentIssuesTab
