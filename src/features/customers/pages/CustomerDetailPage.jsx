import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import Alert from '../../../components/ui/Alert'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatInr, humanize } from '../../../services/format'
import LoanStatusBadge from '../../lms/components/LoanStatusBadge'
import StatusBadge from '../../los/applications/components/StatusBadge'
import AddressesCard from '../components/AddressesCard'
import { findCustomerApplications, findCustomerLoans, getCustomer } from '../services/customerService'

function Field({ label, children, mono }) {
  return (
    <div>
      <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-brand-dim">{label}</dt>
      <dd className={`mt-0.5 text-[13.5px] ${mono ? 'font-mono' : ''}`}>{children ?? '—'}</dd>
    </div>
  )
}

/** One customer: masked profile, applications where they are the primary applicant, and their loan accounts. */
function CustomerDetailPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const canSeeApps = can('LOS_APPLICATION:VIEW') || can('LOS_APPLICATION:VIEW_BRANCH')
  const canSeeLoans = can('LMS_LOAN:VIEW')

  const customer = useAsync(() => getCustomer(id), [id])
  const c = customer.data
  const linked = useAsync(async () => {
    if (!c || !canSeeApps) return null
    const apps = await findCustomerApplications(c)
    const loans = canSeeLoans ? await findCustomerLoans(c, apps.applications) : []
    return { ...apps, loans }
  }, [c, canSeeApps, canSeeLoans])

  const back = <Link to="/customers" className="mb-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-blue"><ArrowLeft size={14} /> Customers</Link>
  if (customer.loading) return <Loader />
  if (customer.error) return (<><PageHeader title="Customer" back={back} /><Alert error={customer.error} /></>)

  return (
    <>
      <PageHeader title={c.name} subtitle={`CIF ${c.cifNo ?? '—'} · ${humanize(c.type)}`} back={back} />

      <Card title="Profile">
        <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="CIF number">{c.cifNo}</Field>
          <Field label="Type">{humanize(c.type)}</Field>
          <Field label="Date of birth">{formatDate(c.dob)}</Field>
          <Field label="PAN" mono>{c.panMasked}</Field>
          <Field label="Mobile" mono>{c.mobileMasked}</Field>
          <Field label="Email" mono>{c.emailMasked}</Field>
        </dl>
        <p className="mt-4 text-[11.5px] text-brand-dim">PAN, mobile and email are masked. Full values are only used inside the application journey.</p>
      </Card>

      <AddressesCard customerId={c.id} />

      {canSeeApps && (
        <Card title="Applications" className="mt-5" bodyClassName="p-0">
          {linked.loading ? <Loader /> : linked.error ? <div className="p-4"><Alert error={linked.error} /></div>
            : linked.data?.applications.length ? (
              <div className="overflow-x-auto">
                <table className="se-table w-full">
                  <thead className="bg-brand-bg/60">
                    <tr><th>Application</th><th>Product</th><th className="!text-right">Amount</th><th>Tenure</th><th>Status</th><th>Date</th></tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {linked.data.applications.map((a) => (
                      <tr key={a.id}>
                        <td><Link to={`/los/applications/${a.id}`} className="font-semibold text-brand-blue hover:underline">{a.applicationNo}</Link></td>
                        <td>{a.productCode}</td>
                        <td className="text-right">{formatInr(a.requestedAmount, { decimals: false })}</td>
                        <td>{a.tenureMonths} months</td>
                        <td><StatusBadge status={a.status} /></td>
                        <td>{formatDate(a.applicationDate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title="No applications found" />}
          <p className="border-t border-brand-border px-4 py-3 text-[11.5px] text-brand-dim">
            Applications where this customer is the main applicant, within your branch access. Applications where they are
            only a co-applicant are not listed.
            {linked.data?.partial && ' Many applications share this name, so the list may be incomplete.'}
          </p>
        </Card>
      )}

      {canSeeApps && canSeeLoans && (
        <Card title="Loan accounts" className="mt-5" bodyClassName="p-0">
          {linked.loading ? <Loader /> : linked.error ? null : linked.data?.loans.length ? (
            <div className="overflow-x-auto">
              <table className="se-table w-full">
                <thead className="bg-brand-bg/60">
                  <tr><th>Loan</th><th>Status</th><th className="!text-right">Sanctioned</th><th className="!text-right">Disbursed</th>
                    <th className="!text-right">EMI</th><th>Maturity</th><th className="!text-right">DPD</th></tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {linked.data.loans.map((l) => (
                    <tr key={l.id}>
                      <td><Link to={`/lms/loans/${l.id}`} className="font-semibold text-brand-blue hover:underline">{l.loanNo}</Link>
                        <div className="text-[11.5px] text-brand-dim">{l.productCode}</div></td>
                      <td><LoanStatusBadge status={l.status} /></td>
                      <td className="text-right">{formatInr(l.sanctionedAmount, { decimals: false })}</td>
                      <td className="text-right">{formatInr(l.disbursedAmount, { decimals: false })}</td>
                      <td className="text-right">{formatInr(l.emi)}</td>
                      <td>{formatDate(l.maturityDate)}</td>
                      <td className={`text-right font-semibold ${l.dpd > 0 ? 'text-brand-redDark' : ''}`}>{l.dpd}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No loan accounts" />}
        </Card>
      )}
    </>
  )
}

export default CustomerDetailPage
