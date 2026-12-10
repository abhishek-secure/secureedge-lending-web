import { humanize } from '../../../../services/format'
import { STATUS_META } from '../constants/statuses'

const TONES = {
  gray: 'bg-brand-bg text-brand-slate',
  blue: 'bg-brand-blueSoft text-brand-blue',
  amber: 'bg-brand-amberSoft text-[#B7791F]',
  orange: 'bg-brand-orangeSoft text-brand-orange',
  green: 'bg-brand-greenSoft text-brand-green',
  red: 'bg-brand-redSoft text-brand-redDark',
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] ?? { label: humanize(status), tone: 'gray' }
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${TONES[meta.tone]}`}>
      {meta.label}
    </span>
  )
}

export default StatusBadge
