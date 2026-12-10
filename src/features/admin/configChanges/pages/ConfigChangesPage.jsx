import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime } from '../../../../services/format'
import DecisionModal from '../components/DecisionModal'
import PayloadView from '../components/PayloadView'
import { ACTION_STYLE, CONFIG_TYPES, configTypeLabel, getConfigChange, listConfigChanges, STATUS_STYLE, STATUSES } from '../services/configChangeService'

const statusLabel = (s) => STATUSES.find((x) => x.code === s)?.label ?? s

/** Expanded row: loads the request fresh, so a decision made meanwhile by another admin shows. */
function ChangeDetail({ id }) {
  const { data: c, error, loading } = useAsync(() => getConfigChange(id), [id])
  if (loading) return <Loader />
  if (error) return <Alert error={error} />
  return (
    <>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-brand-dim">
        {c.action === 'DELETE' ? 'Row to deactivate' : 'Proposed values'}
      </p>
      <PayloadView payload={c.payload} />
      {c.decidedAt && (
        <p className="mt-4 border-t border-brand-border pt-3 text-[12.5px]">
          <b>{statusLabel(c.status)}</b> by {c.decidedByName} on {formatDateTime(c.decidedAt)}
          {c.decisionRemarks && <> · “{c.decisionRemarks}”</>}
        </p>
      )}
    </>
  )
}

/**
 * Checker inbox for admin configuration changes (maker-checker). Another admin approves or rejects;
 * the requester can only withdraw their own request. Auditors see it read-only.
 */
function ConfigChangesPage() {
  const { user, can } = useAuth()
  const canDecide = can('ADMIN_CONFIG:APPROVE')
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || 'PENDING'
  const type = params.get('type') || ''
  const setParam = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })

  const list = useAsync(() => listConfigChanges({ status: status === 'ALL' ? null : status, type }), [status, type])
  const pending = useAsync(() => listConfigChanges({ status: 'PENDING' }), [list.data])
  const [open, setOpen] = useState(null)
  const [decision, setDecision] = useState(null) // { change, kind }
  const [notice, setNotice] = useState(null)

  const rows = list.data ?? []
  const pendingCount = pending.data?.length ?? 0

  return (
    <>
      <PageHeader title="Config approvals"
        subtitle="Changes to the delegation matrix, scorecards, charges, checklists and legal clauses go live only after another admin approves them" />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap rounded-lg border border-brand-border bg-white p-1" role="tablist">
          {STATUSES.map((s) => (
            <button key={s.code} type="button" role="tab" aria-selected={status === s.code}
              className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${status === s.code ? 'bg-brand-red text-white' : 'text-brand-slate hover:bg-brand-bg'}`}
              onClick={() => { setParam('status', s.code); setOpen(null) }}>
              {s.label}
              {s.code === 'PENDING' && pendingCount > 0 && (
                <span className={`ml-1.5 rounded-full px-1.5 text-[11px] ${status === s.code ? 'bg-white/25' : 'bg-brand-amberSoft text-[#B7791F]'}`}>{pendingCount}</span>
              )}
            </button>
          ))}
        </div>
        <FormField label="Type" name="type" as="select" options={CONFIG_TYPES} placeholder="All types" value={type}
          onChange={(e) => setParam('type', e.target.value)} className="min-w-[200px]" />
      </div>

      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}

      <Card bodyClassName="p-0">
        {list.loading && !list.data ? <Loader /> : list.error ? <div className="p-4"><Alert error={list.error} /></div> : !rows.length ? (
          <EmptyState title={status === 'PENDING' ? 'Nothing waiting for approval' : 'No change requests'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="config-change-table">
              <thead className="bg-brand-bg/60">
                <tr><th><span className="sr-only">Expand</span></th><th>Type</th><th>Item</th><th>Action</th><th>Requested by</th><th>Reason</th><th>Status</th>
                  <th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((c) => {
                  const mine = c.requestedBy === user?.id
                  const isOpen = open === c.id
                  const [actionLabel, actionCls] = ACTION_STYLE[c.action] ?? [c.action, 'bg-brand-bg text-brand-slate']
                  return (
                    <Fragment key={c.id}>
                      <tr className="cursor-pointer hover:bg-brand-bg/40" onClick={() => setOpen(isOpen ? null : c.id)} data-testid={`change-${c.id}`}>
                        <td className="w-8 text-brand-dim">{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                        <td className="font-semibold">{configTypeLabel(c.configType)}</td>
                        <td className="font-mono text-[12px]">{c.configKey}</td>
                        <td><span className={`rounded px-2 py-0.5 text-[11.5px] font-semibold ${actionCls}`}>{actionLabel}</span></td>
                        <td>{c.requestedByName}{mine && <span className="text-brand-dim"> (you)</span>}
                          <span className="block text-[11.5px] text-brand-dim">{formatDateTime(c.requestedAt)}</span></td>
                        <td className="max-w-[280px] !whitespace-normal text-brand-slate">{c.reason}</td>
                        <td><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATUS_STYLE[c.status] ?? ''}`}>{statusLabel(c.status)}</span></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {c.status === 'PENDING' && canDecide && (
                            <div className="flex justify-end gap-2">
                              {mine ? (
                                <>
                                  <span className="self-center text-[11.5px] text-brand-dim">Needs another admin</span>
                                  <Button size="sm" variant="ghost" onClick={() => setDecision({ change: c, kind: 'withdraw' })}>Withdraw</Button>
                                </>
                              ) : (
                                <>
                                  <Button size="sm" onClick={() => setDecision({ change: c, kind: 'approve' })}>Approve</Button>
                                  <Button size="sm" variant="danger" onClick={() => setDecision({ change: c, kind: 'reject' })}>Reject</Button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-brand-bg/30">
                          <td />
                          <td colSpan={7} className="!whitespace-normal py-4">
                            <ChangeDetail id={c.id} />
                          </td>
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

      <DecisionModal change={decision?.change} kind={decision?.kind} onClose={() => setDecision(null)}
        onDone={(_r, msg) => { setNotice(msg); list.reload() }} />
    </>
  )
}

export default ConfigChangesPage
