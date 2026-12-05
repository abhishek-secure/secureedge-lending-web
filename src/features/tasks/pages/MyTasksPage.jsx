import { Link } from 'react-router-dom'
import Alert from '../../../components/ui/Alert'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAsync } from '../../../hooks/useAsync'
import { formatDateTime, humanize } from '../../../services/format'
import { myTasks } from '../../los/underwriting/uwService'
import StatusBadge from '../../los/applications/components/StatusBadge'

/** Work inbox: cases routed to the user's role at their approval level, inside their data scope. */
function MyTasksPage() {
  const { data, error, loading } = useAsync(() => myTasks(), [])
  return (
    <>
      <PageHeader title="My tasks" subtitle="Cases waiting for your role and approval level" />
      <Card bodyClassName="p-0">
        {loading ? <Loader /> : error ? <div className="p-4"><Alert error={error} /></div> : !data.length ? <EmptyState title="Nothing waiting for you" /> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="task-table">
              <thead className="bg-brand-bg/60"><tr><th>Case</th><th>Stage</th><th>Assigned to</th><th>Due</th><th>Note</th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {data.map((t) => (
                  <tr key={t.id}>
                    <td><Link className="font-semibold text-brand-blue hover:underline" to={`/los/applications/${t.entityId}`}>{t.reference}</Link></td>
                    <td><StatusBadge status={t.stage} /></td>
                    <td>{humanize(t.assignedRole)}{t.assignedBranchType && ` @ ${t.assignedBranchType}`}</td>
                    <td className={t.overdue ? 'font-semibold text-brand-redDark' : ''}>{formatDateTime(t.dueAt)}{t.overdue && ' · overdue'}</td>
                    <td className="!whitespace-normal text-brand-slate">{t.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

export default MyTasksPage
