import { humanize } from '../../../services/format'

const CLS = {
  CREATED: 'bg-brand-bg text-brand-slate', PARTIALLY_DISBURSED: 'bg-brand-blueSoft text-brand-blue',
  ACTIVE: 'bg-brand-greenSoft text-brand-green', OVERDUE: 'bg-brand-amberSoft text-[#B7791F]',
  NPA: 'bg-brand-redSoft text-brand-redDark', CLOSED: 'bg-brand-bg text-brand-slate',
  RESTRUCTURED: 'bg-brand-orangeSoft text-brand-orange', WRITTEN_OFF: 'bg-brand-dark text-white',
}

function LoanStatusBadge({ status }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${CLS[status] ?? 'bg-brand-bg text-brand-slate'}`}>{humanize(status)}</span>
}

export default LoanStatusBadge
