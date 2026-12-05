import { ArrowRight, Clock, FileText, ShieldCheck, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import Alert from '../../../components/ui/Alert'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatInr } from '../../../services/format'
import StatusBadge from '../../los/applications/components/StatusBadge'
import { searchApplications } from '../../los/applications/services/applicationService'

const TILES = [
  { status: 'DRAFT', label: 'Drafts', icon: FileText, tone: 'text-brand-slate bg-brand-bg' },
  { status: 'KYC_PENDING', label: 'KYC pending', icon: ShieldCheck, tone: 'text-[#B7791F] bg-brand-amberSoft' },
  { status: 'PENDING_SANCTION', label: 'Pending sanction', icon: Clock, tone: 'text-brand-orange bg-brand-orangeSoft' },
  { status: 'CANCELLED', label: 'Cancelled', icon: XCircle, tone: 'text-brand-redDark bg-brand-redSoft' },
]

/** Pipeline overview for the user's data scope. Real-time MIS arrives with the reporting module. */
function DashboardPage() {
  const { user, can } = useAuth()
  const canView = can('LOS_APPLICATION:VIEW', 'LOS_APPLICATION:VIEW_BRANCH')
  const { data, error, loading } = useAsync(async () => {
    if (!canView) return null
    const [counts, recent] = await Promise.all([
      Promise.all(TILES.map((t) => searchApplications({ status: t.status, size: 1 }).then((r) => r.totalElements))),
      searchApplications({ size: 6 }),
    ])
    return { counts, recent: recent.content }
  }, [canView])

  return (
    <>
      <PageHeader title={`Welcome, ${user?.fullName?.split(' ')[0] ?? ''}`} subtitle="Your loan origination pipeline at a glance" />
      {!canView ? (
        <Card><p className="text-[13.5px] text-brand-slate">Use the menu to open the screens available to your role.</p></Card>
      ) : loading ? <Loader /> : error ? <Alert error={error} /> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {TILES.map((t, i) => (
              <Link key={t.status} to={`/los/applications?status=${t.status}`}
                className="flex items-center gap-4 rounded-card border border-brand-border bg-white p-5 shadow-card transition hover:border-brand-red/40">
                <span className={`grid h-12 w-12 place-items-center rounded-xl ${t.tone}`}><t.icon size={22} /></span>
                <span><span className="block text-[26px] font-bold leading-none">{data.counts[i]}</span>
                  <span className="text-[12.5px] text-brand-dim">{t.label}</span></span>
              </Link>
            ))}
          </div>
          <Card title="Recent applications" bodyClassName="p-0"
            actions={<Link to="/los/applications" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-blue">View all <ArrowRight size={14} /></Link>}>
            {data.recent.length === 0 ? <p className="p-5 text-[13px] text-brand-dim">No applications yet.</p> : (
              <ul className="divide-y divide-brand-border">
                {data.recent.map((a) => (
                  <li key={a.id}>
                    <Link to={`/los/applications/${a.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-brand-bg/50">
                      <span><span className="block text-[13.5px] font-semibold">{a.applicantName}</span>
                        <span className="text-[12px] text-brand-dim">{a.applicationNo} · {a.productCode} · {formatDate(a.applicationDate)}</span></span>
                      <span className="flex items-center gap-4"><span className="text-[13px] font-semibold">{formatInr(a.requestedAmount, { decimals: false })}</span>
                        <StatusBadge status={a.status} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  )
}

export default DashboardPage
