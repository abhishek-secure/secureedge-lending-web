import { formatDateTime, formatDuration, humanize } from '../../../../services/format'
import StatusBadge from './StatusBadge'

/** los_status_history rendered newest first, with time spent in the previous stage (TAT). */
function StatusTimeline({ history }) {
  const items = [...history].reverse()
  return (
    <ol className="relative ml-2 border-l border-brand-border">
      {items.map((h, i) => (
        <li key={`${h.at}-${i}`} className="mb-5 ml-5 last:mb-0">
          <span className={`absolute -left-[6px] mt-1.5 h-3 w-3 rounded-full border-2 border-white ${i === 0 ? 'bg-brand-red' : 'bg-brand-dim'}`} />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={h.toStatus} />
            <span className="text-[12.5px] font-semibold">{humanize(h.action)}</span>
          </div>
          <p className="mt-1 text-[11.5px] text-brand-dim">
            {formatDateTime(h.at)}{h.userId ? ` · ${h.userName ?? `user #${h.userId}`}` : ' · system'}
            {h.stageDurationSeconds != null && ` · ${formatDuration(h.stageDurationSeconds)} in previous stage`}
          </p>
          {h.remarks && <p className="mt-1 text-[12.5px] text-brand-slate">“{h.remarks}”</p>}
        </li>
      ))}
    </ol>
  )
}

export default StatusTimeline
