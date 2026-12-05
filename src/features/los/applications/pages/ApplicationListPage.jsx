import { FilePlus2, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import Pagination from '../../../../components/ui/Pagination'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate, formatInr } from '../../../../services/format'
import StatusBadge from '../components/StatusBadge'
import { STATUS_FILTERS, STATUS_META } from '../constants/statuses'
import { searchApplications } from '../services/applicationService'

/** Work queue / search. Filters live in the URL so a filtered list can be bookmarked or shared. */
function ApplicationListPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filters = {
    status: params.get('status') ?? '',
    q: params.get('q') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    page: Number(params.get('page') ?? 0),
  }
  const [query, setQuery] = useState(filters.q)
  const { data, error, loading } = useAsync(() => searchApplications(filters),
    [filters.status, filters.q, filters.from, filters.to, filters.page])

  const update = (patch) => {
    const next = { ...filters, page: 0, ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== 0)))
  }

  return (
    <>
      <PageHeader title="Loan Applications" subtitle="Applications in your data scope, newest first"
        actions={can('LOS_APPLICATION:CREATE') && (
          <Button icon={FilePlus2} onClick={() => navigate('/los/applications/new')}>New application</Button>)} />

      <Card bodyClassName="p-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-brand-border p-4">
          <form className="relative min-w-[240px] flex-1" onSubmit={(e) => { e.preventDefault(); update({ q: query.trim() }) }}>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-dim" />
            <input className="se-input pl-9" placeholder="Search by application no. or applicant name" value={query}
              onChange={(e) => setQuery(e.target.value)} aria-label="Search applications" />
          </form>
          <select className="se-input w-auto" value={filters.status} onChange={(e) => update({ status: e.target.value })} aria-label="Status">
            <option value="">All statuses</option>
            {STATUS_FILTERS.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
          <input type="date" className="se-input w-auto" value={filters.from} onChange={(e) => update({ from: e.target.value })} aria-label="From date" />
          <input type="date" className="se-input w-auto" value={filters.to} onChange={(e) => update({ to: e.target.value })} aria-label="To date" />
        </div>

        {error && <div className="p-4"><Alert error={error} /></div>}
        {loading ? <Loader /> : data?.content?.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="se-table w-full">
                <thead className="bg-brand-bg/60">
                  <tr><th>Application no.</th><th>Applicant</th><th>Product</th><th>Channel</th>
                    <th className="!text-right">Amount</th><th>Tenure</th><th>Status</th><th>Date</th></tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {data.content.map((a) => (
                    <tr key={a.id} className="cursor-pointer hover:bg-brand-bg/50" onClick={() => navigate(`/los/applications/${a.id}`)}>
                      <td><Link to={`/los/applications/${a.id}`} className="font-semibold text-brand-blue hover:underline"
                        onClick={(e) => e.stopPropagation()}>{a.applicationNo}</Link></td>
                      <td>{a.applicantName}</td>
                      <td>{a.productCode}</td>
                      <td>{a.channel}</td>
                      <td className="text-right font-medium">{formatInr(a.requestedAmount, { decimals: false })}</td>
                      <td>{a.tenureMonths} m</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>{formatDate(a.applicationDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination {...data} onChange={(page) => update({ page })} />
          </>
        ) : !error && (
          <EmptyState title="No applications found">Try clearing filters{can('LOS_APPLICATION:CREATE') && ' or create a new application'}.</EmptyState>
        )}
      </Card>
    </>
  )
}

export default ApplicationListPage
