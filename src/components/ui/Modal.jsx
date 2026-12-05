import { X } from 'lucide-react'
import { useEffect } from 'react'

/** Accessible modal dialog. Closes on Escape and backdrop click unless `busy`. */
function Modal({ open, title, onClose, children, footer, busy = false, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`max-h-[92vh] w-full ${width} overflow-hidden rounded-card bg-white shadow-modal`}
        onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-brand-border px-5 py-4">
          <h3 className="text-[16px] font-semibold">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} disabled={busy}
            className="grid h-8 w-8 place-items-center rounded-full text-brand-dim hover:bg-brand-bg"><X size={18} /></button>
        </header>
        <div className="max-h-[65vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-brand-border px-5 py-3.5">{footer}</footer>}
      </div>
    </div>
  )
}

export default Modal
