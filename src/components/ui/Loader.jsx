import { Loader2 } from 'lucide-react'

function Loader({ label = 'Loading…', full = false }) {
  return (
    <div className={`flex items-center justify-center gap-2 text-[13px] text-brand-dim ${full ? 'min-h-[50vh]' : 'py-10'}`}>
      <Loader2 size={18} className="animate-spin text-brand-red" /> {label}
    </div>
  )
}

export default Loader
