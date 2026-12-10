import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import ReasonRequestModal from '../../configChanges/components/ReasonRequestModal'
import { listConfigChanges } from '../../configChanges/services/configChangeService'
import ClauseFormModal from '../components/ClauseFormModal'
import { clauseKey, CONFIG_TYPE, DOCUMENTS, isPlaceholder, LANGUAGE, listClauses, requestWithdrawClause } from '../services/legalClauseService'

const ACTION_TEXT = { CREATE: 'new', UPDATE: 'rewording', DELETE: 'withdrawal' }

/** Bank legal clauses of the loan agreement and DP note (maker-checker via Config approvals). */
function LegalClausesPage() {
  const { can } = useAuth()
  const canEdit = can('ADMIN_LEGAL:UPDATE')
  const canSeeChanges = can('ADMIN_CONFIG:VIEW')
  const [params, setParams] = useSearchParams()
  const documentType = DOCUMENTS.some((d) => d.code === params.get('doc')) ? params.get('doc') : DOCUMENTS[0].code
  const doc = DOCUMENTS.find((d) => d.code === documentType)

  const data = useAsync(() => Promise.all([
    listClauses(documentType),
    canSeeChanges ? listConfigChanges({ status: 'PENDING', type: CONFIG_TYPE }) : Promise.resolve([]),
  ]), [documentType])
  const [open, setOpen] = useState(null)
  const [showWithdrawn, setShowWithdrawn] = useState(false)
  const [editing, setEditing] = useState(null) // { clause } ; null clause = new
  const [withdrawing, setWithdrawing] = useState(null)
  const [notice, setNotice] = useState(null)

  const [clauses, pendingChanges] = data.data ?? [[], []]
  const pending = Object.fromEntries(pendingChanges.map((c) => [c.configKey, c]))
  const docPending = pendingChanges.filter((c) => c.configKey.startsWith(`${documentType}/`))
  const rows = clauses.filter((c) => showWithdrawn || c.active).sort((a, b) => a.clauseNo - b.clauseNo)
  const activeCount = clauses.filter((c) => c.active).length
  const requested = (change) => {
    setEditing(null); setWithdrawing(null)
    setNotice(`Change request #${change.id} sent. It goes live after another admin approves it in Config approvals.`)
    data.reload()
  }
  const choose = (code) => { setOpen(null); setNotice(null); setParams((p) => { const n = new URLSearchParams(p); n.set('doc', code); return n }, { replace: true }) }

  return (
    <>
      <PageHeader title="Legal clauses" subtitle="The bank's standard clauses printed in every new loan agreement and DP note (English)."
        actions={canEdit && <Button icon={Plus} onClick={() => setEditing({ clause: null })}>New clause</Button>} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-brand-border bg-white p-1" role="tablist">
          {DOCUMENTS.map((d) => (
            <button key={d.code} type="button" role="tab" aria-selected={documentType === d.code}
              className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${documentType === d.code ? 'bg-brand-red text-white' : 'text-brand-slate hover:bg-brand-bg'}`}
              onClick={() => choose(d.code)}>{d.label}</button>
          ))}
        </div>
        <label className="inline-flex items-center gap-2 text-[13px] font-medium">
          <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={showWithdrawn} onChange={(e) => setShowWithdrawn(e.target.checked)} />
          Show withdrawn clauses
        </label>
      </div>

      <div className="mb-4 space-y-3">
        {notice && <Alert tone="success">{notice}</Alert>}
        {docPending.length > 0 && (
          <Alert tone="info">
            {docPending.length} {doc.label.toLowerCase()} request{docPending.length > 1 ? 's are' : ' is'} waiting for approval.{' '}
            <Link to="/admin/config-changes?status=PENDING&type=LEGAL_CLAUSE" className="font-semibold underline">Open Config approvals</Link>
          </Alert>
        )}
        {clauses.some((c) => c.active && isPlaceholder(c)) && (
          <Alert>Some clauses still have placeholder text. The bank&apos;s legal team must provide the final wording before go-live.</Alert>
        )}
        {documentType === 'LOAN_AGREEMENT' && <p className="text-[12px] text-brand-dim">Clauses 1-6 of the agreement (loan terms, rate, EMI…) are printed from the sanction; bank clauses start at 7.</p>}
      </div>

      <Card bodyClassName="p-0">
        {data.loading && !data.data ? <Loader /> : data.error ? <div className="p-4"><Alert error={data.error} /></div> : !rows.length ? (
          <EmptyState title={`No ${doc.label.toLowerCase()} clauses`} />
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="clause-table">
              <thead className="bg-brand-bg/60"><tr><th><span className="sr-only">Expand</span></th><th>No.</th><th>Title</th><th>Legal ref</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((c) => {
                  const key = clauseKey(c)
                  const p = pending[key]
                  const isOpen = open === key
                  const lastDpClause = documentType === 'DP_NOTE' && activeCount === 1 && c.active
                  return (
                    <Fragment key={key}>
                      <tr className={`cursor-pointer hover:bg-brand-bg/40 ${c.active ? '' : 'text-brand-dim'}`} onClick={() => setOpen(isOpen ? null : key)}>
                        <td className="w-8 text-brand-dim">{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                        <td className="font-semibold">{c.clauseNo}</td>
                        <td className="!whitespace-normal">
                          <p className="font-semibold">{c.title}</p>
                          {!isOpen && <p className="line-clamp-1 max-w-[520px] text-[11.5px] text-brand-slate">{c.body}</p>}
                        </td>
                        <td className="font-mono text-[12px]">{c.legalRef || <span className="text-brand-dim">—</span>}</td>
                        <td>
                          <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${c.active ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-bg text-brand-slate'}`}>
                            {c.active ? 'In use' : 'Withdrawn'}</span>
                          {c.active && isPlaceholder(c) && <span className="ml-2 rounded-full bg-brand-redSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-brand-redDark">Placeholder</span>}
                          {p && <span className="ml-2 rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B7791F]">Pending {ACTION_TEXT[p.action]}</span>}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {canEdit && !p && (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="secondary" onClick={() => setEditing({ clause: c })}>{c.active ? 'Reword' : 'Reinstate'}</Button>
                              {c.active && !lastDpClause && <Button size="sm" variant="ghost" onClick={() => setWithdrawing(c)}>Withdraw</Button>}
                            </div>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-brand-bg/30">
                          <td />
                          <td colSpan={5} className="!whitespace-pre-wrap py-4 text-[12.5px] leading-relaxed">{c.body}</td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <ClauseFormModal documentType={documentType} clause={editing.clause} taken={new Set([...clauses.map((c) => c.clauseNo),
          ...docPending.map((c) => Number(c.configKey.split('/')[2]))])}
          onClose={() => setEditing(null)} onRequested={requested} />
      )}
      <ReasonRequestModal open={Boolean(withdrawing)} title={`Withdraw clause ${withdrawing?.clauseNo ?? ''}`}
        send={(reason) => requestWithdrawClause(documentType, LANGUAGE, withdrawing.clauseNo, reason)}
        onClose={() => setWithdrawing(null)} onRequested={requested}>
        Once approved, <b>{withdrawing?.title}</b> is no longer printed in new {doc.label.toLowerCase()}s. Documents already issued keep it.
      </ReasonRequestModal>
    </>
  )
}

export default LegalClausesPage
