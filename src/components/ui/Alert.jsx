import { AlertCircle, CheckCircle2, Info } from 'lucide-react'

const TONES = {
  error: ['bg-brand-redSoft text-brand-redDark', AlertCircle],
  success: ['bg-brand-greenSoft text-brand-green', CheckCircle2],
  info: ['bg-brand-blueSoft text-brand-blue', Info],
}

/** Inline message. For API errors pass `error` (an ApiError) to also show the trace id. */
function Alert({ tone = 'error', children, error }) {
  if (!children && !error) return null
  const [cls, Icon] = TONES[tone]
  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-lg px-4 py-3 text-[13px] font-medium ${cls}`}>
      <Icon size={18} className="mt-px shrink-0" />
      <div>
        {children ?? error?.message}
        {error?.traceId && <span className="ml-2 text-[11px] opacity-70">Ref: {error.traceId}</span>}
      </div>
    </div>
  )
}

export default Alert
