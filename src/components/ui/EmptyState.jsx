import { Inbox } from 'lucide-react'

function EmptyState({ title = 'Nothing here yet', children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-bg text-brand-dim"><Inbox size={22} /></span>
      <p className="text-[14px] font-semibold text-brand-ink">{title}</p>
      {children && <div className="text-[13px] text-brand-dim">{children}</div>}
    </div>
  )
}

export default EmptyState
