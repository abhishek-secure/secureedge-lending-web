import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDateTime } from '../../../services/format'
import StatusBadge from '../../los/applications/components/StatusBadge'
import ReassignTaskModal from '../ReassignTaskModal'
import { ASSIGNED_FILTERS, claimTask, myTasks, releaseTask, roleLabel, roleQueue, TASK_ROLES, taskLink } from '../taskService'

const TABS = [{ code: 'inbox', label: 'My inbox' }, { code: 'queue', label: 'Role queue' }]

/**
 * Work inbox and role queue. Tasks are routed to a role; one person claims a task to work on it,
 * releases it to hand it back, and a supervisor (TASK:REASSIGN) can move it to a named user.
 */
function MyTasksPage() {
  const { user, can } = useAuth()
  const [params, setParams] = useSearchParams()
  const supervisor = can('TASK:VIEW_ALL')
  const canReassign = can('TASK:REASSIGN')

  // Roles whose queue this user may open: own roles, or every task role for a supervisor.
  const roles = useMemo(() => (supervisor ? TASK_ROLES
    : TASK_ROLES.filter((r) => user?.roles?.includes(r.code))), [supervisor, user])

  const tab = params.get('tab') === 'queue' ? 'queue' : 'inbox'
  const role = params.get('role') || roles[0]?.code || ''
  const assigned = params.get('assigned') || 'ALL'
  const setParam = (k, v) => setParams((p) => { const n = new URLSearchParams(p); n.set(k, v); return n }, { replace: true })

  const list = useAsync(() => (tab === 'queue' ? (role ? roleQueue(role, assigned) : Promise.resolve([])) : myTasks()),
    [tab, role, assigned])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [reassigning, setReassigning] = useState(null)

  const act = async (key, fn, message) => {
    setBusy(key); setError(null); setNotice(null)
    try { await fn(); setNotice(message) } catch (e) { setError(e) } finally { setBusy(null); list.reload() }
  }

  const holder = (t) => {
    if (t.claimedByMe) return <span className="font-semibold text-brand-green">You</span>
    if (t.assignedUser) return <span>User #{t.assignedUser}</span>
    return <span className="text-brand-dim">Unassigned</span>
  }

  const rows = list.data ?? []
  return (
    <>
      <PageHeader title="My tasks" subtitle="Claim a case to work on it; release it to hand it back to the queue" />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex rounded-lg border border-brand-border bg-white p-1" role="tablist">
          {TABS.map((t) => (
            <button key={t.code} type="button" role="tab" aria-selected={tab === t.code}
              className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${tab === t.code ? 'bg-brand-red text-white' : 'text-brand-slate hover:bg-brand-bg'}`}
              onClick={() => setParam('tab', t.code)}>{t.label}</button>
          ))}
        </div>
        {tab === 'queue' && (
          <>
            <FormField label="Role" name="role" as="select" value={role} options={roles} placeholder={roles.length ? 'Select role' : 'No task roles'}
              onChange={(e) => setParam('role', e.target.value)} className="min-w-[220px]" />
            <FormField label="Show" name="assigned" as="select" value={assigned} options={ASSIGNED_FILTERS}
              onChange={(e) => setParam('assigned', e.target.value || 'ALL')} className="min-w-[170px]" />
          </>
        )}
      </div>

      <div className="mb-4 space-y-3 empty:hidden">
        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert error={error} />}
      </div>

      <Card bodyClassName="p-0">
        {list.loading && !list.data ? <Loader /> : list.error ? <div className="p-4"><Alert error={list.error} /></div> : !rows.length ? (
          <EmptyState title={tab === 'inbox' ? 'Nothing waiting for you' : 'No open tasks in this queue'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="task-table">
              <thead className="bg-brand-bg/60">
                <tr><th>Case</th><th>Stage</th><th>Role</th><th>Held by</th><th>Due</th><th>Note</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((t) => {
                  const link = taskLink(t)
                  const canRelease = t.assignedUser && (t.claimedByMe || canReassign)
                  return (
                    <tr key={t.id} data-testid={`task-${t.id}`}>
                      <td>{link ? <Link className="font-semibold text-brand-blue hover:underline" to={link}>{t.reference}</Link>
                        : <span className="font-semibold">{t.reference}</span>}</td>
                      <td><StatusBadge status={t.stage} /></td>
                      <td>{roleLabel(t.assignedRole)}{t.assignedBranchType && ` @ ${t.assignedBranchType}`}</td>
                      <td>{holder(t)}{t.claimedAt && <span className="block text-[11.5px] text-brand-dim">since {formatDateTime(t.claimedAt)}</span>}</td>
                      <td className={t.overdue ? 'font-semibold text-brand-redDark' : ''}>{formatDateTime(t.dueAt)}{t.overdue && ' · overdue'}</td>
                      <td className="!whitespace-normal text-brand-slate">{t.remarks}</td>
                      <td>
                        <div className="flex justify-end gap-2">
                          {!t.assignedUser && user?.roles?.includes(t.assignedRole) && (
                            <Button size="sm" loading={busy === `c${t.id}`}
                              onClick={() => act(`c${t.id}`, () => claimTask(t.id), `${t.reference} is now yours.`)}>Claim</Button>
                          )}
                          {canRelease && (
                            <Button size="sm" variant="secondary" loading={busy === `r${t.id}`}
                              onClick={() => act(`r${t.id}`, () => releaseTask(t.id), `${t.reference} is back in the ${roleLabel(t.assignedRole)} queue.`)}>Release</Button>
                          )}
                          {canReassign && <Button size="sm" variant="ghost" onClick={() => setReassigning(t)}>Reassign</Button>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ReassignTaskModal task={reassigning} onClose={() => setReassigning(null)}
        onDone={(msg) => { setNotice(msg); setError(null); list.reload() }} />
    </>
  )
}

export default MyTasksPage
