import { Link, useSearchParams } from 'react-router-dom'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import Pagination from '../../../components/ui/Pagination'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatInr } from '../../../services/format'
import LoanStatusBadge from '../components/LoanStatusBadge'
import { searchLoans } from '../lmsService'

const STATUSES = ['CREATED', 'PARTIALLY_DISBURSED', 'ACTIVE', 'OVERDUE', 'NPA', 'CLOSED']

function LoanListPage() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const dpdFrom = params.get('dpdFrom') ?? ''
  const page = Number(params.get('page') ?? 0)
  const { data, error, loading } = useAsync(() => searchLoans({ status: status || undefined, dpdFrom: dpdFrom || undefined, page, size: 20 }),
    [status, dpdFrom, page])
  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); p.delete('page'); setParams(p) }
  return (
    <>
      <PageHeader title="Loan accounts" subtitle="Disbursed and to-be-disbursed loans in your branches" />
      <Card bodyClassName="p-0">
        <div className="grid gap-3 border-b border-brand-border p-4 sm:grid-cols-4">
          <FormField label="Status" name="lnStatus" as="select" value={status} onChange={(e) => set('status', e.target.value)}
            options={[{ code: '', label: 'All' }, ...STATUSES.map((s) => ({ code: s, label: s.replace('_', ' ') }))]} />
          <FormField label="DPD at least" name="lnDpd" type="number" value={dpdFrom} onChange={(e) => set('dpdFrom', e.target.value)} />
        </div>
        {loading ? <Loader /> : error ? <div className="p-4"><Alert error={error} /></div> : !data.content.length ? <EmptyState title="No loans match" /> : (
          <>
            <div className="overflow-x-auto">
              <table className="se-table w-full" data-testid="loan-table">
                <thead className="bg-brand-bg/60"><tr><th>Loan</th><th>Status</th><th className="!text-right">Sanctioned</th><th className="!text-right">Disbursed</th><th className="!text-right">EMI</th><th>First EMI</th><th className="!text-right">DPD</th></tr></thead>
                <tbody className="divide-y divide-brand-border">
                  {data.content.map((l) => (
                    <tr key={l.id}>
                      <td><Link to={`/lms/loans/${l.id}`} className="font-semibold text-brand-blue hover:underline">{l.loanNo}</Link><div className="text-[11.5px] text-brand-dim">{l.productCode}</div></td>
                      <td><LoanStatusBadge status={l.status} /></td>
                      <td className="text-right">{formatInr(l.sanctionedAmount, { decimals: false })}</td>
                      <td className="text-right">{formatInr(l.disbursedAmount, { decimals: false })}</td>
                      <td className="text-right">{formatInr(l.emi)}</td>
                      <td>{formatDate(l.firstEmiDate)}</td>
                      <td className={`text-right font-semibold ${l.dpd > 0 ? 'text-brand-redDark' : ''}`}>{l.dpd}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { const q = new URLSearchParams(params); q.set('page', p); setParams(q) }} />
          </>
        )}
      </Card>
    </>
  )
}

export default LoanListPage
