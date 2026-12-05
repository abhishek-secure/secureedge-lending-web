import { formatDate } from '../../../services/format'
import { ASSET_CLASS_LABELS as LABEL } from '../constants/assetClasses'

/** IRACP class: SMA amber, NPA red (Blueprint 5.1.5). */
function AssetClassBadge({ assetClass, npaDate }) {
  const npa = !['STANDARD', 'SMA_0', 'SMA_1', 'SMA_2'].includes(assetClass)
  const cls = assetClass === 'STANDARD' ? 'bg-brand-bg text-brand-slate'
    : npa ? 'bg-brand-redSoft text-brand-redDark' : 'bg-brand-amberSoft text-[#B7791F]'
  return (
    <span data-testid="asset-class" className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-bold ${cls}`}>
      {LABEL[assetClass] ?? assetClass}{npa && npaDate && <span className="ml-1 font-normal">since {formatDate(npaDate)}</span>}
    </span>
  )
}

export default AssetClassBadge
