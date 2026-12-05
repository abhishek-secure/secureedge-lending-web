import Alert from '../../../components/ui/Alert'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatInr } from '../../../services/format'
import { ASSET_CLASS_LABELS } from '../constants/assetClasses'
import { assetQuality } from '../lmsService'

/** Portfolio by IRACP class with the latest month-end provision (Blueprint 5.1.5, 13.2). */
function AssetQualityPage() {
  const { data, error, loading } = useAsync(() => assetQuality(), [])
  if (loading) return <Loader />
  if (error) return <Alert error={error} />
  return (
    <>
      <PageHeader title="Asset quality" subtitle={<>As of business date {formatDate(data.asOf)} · provision = latest month-end run</>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3" data-testid="aq-summary">
        {[['Gross advances', formatInr(data.grossAdvances)], ['Gross NPA', formatInr(data.grossNpa)], ['Gross NPA %', `${Number(data.grossNpaPct).toFixed(2)}%`]].map(([k, v]) => (
          <Card key={k}><p className="text-[12px] text-brand-dim">{k}</p><p className="text-[20px] font-bold">{v}</p></Card>
        ))}
      </div>
      <Card bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="se-table w-full" data-testid="aq-table">
            <thead className="bg-brand-bg/60"><tr><th>Class</th><th className="!text-right">Loans</th><th className="!text-right">Principal outstanding</th><th className="!text-right">Provision held</th></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {data.byClass.map((r) => (
                <tr key={r.asset_class}><td className="font-semibold">{ASSET_CLASS_LABELS[r.asset_class] ?? r.asset_class}</td>
                  <td className="text-right">{r.loans}</td><td className="text-right">{formatInr(r.principal_outstanding)}</td>
                  <td className="text-right">{formatInr(r.provision)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

export default AssetQualityPage
