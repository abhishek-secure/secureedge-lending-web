import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Works with the backend PageResponse {page, size, totalElements, totalPages}. */
function Pagination({ page, totalPages, totalElements, size, onChange }) {
  if (!totalElements) return null
  const from = page * size + 1
  const to = Math.min((page + 1) * size, totalElements)
  return (
    <div className="flex items-center justify-between border-t border-brand-border px-4 py-3 text-[12.5px] text-brand-dim">
      <span>Showing {from}–{to} of {totalElements}</span>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={page === 0} onClick={() => onChange(page - 1)}
          className="grid h-8 w-8 place-items-center rounded-md hover:bg-brand-bg disabled:opacity-40"><ChevronLeft size={16} /></button>
        <span className="px-2 font-semibold text-brand-ink">{page + 1} / {Math.max(totalPages, 1)}</span>
        <button type="button" aria-label="Next page" disabled={page + 1 >= totalPages} onClick={() => onChange(page + 1)}
          className="grid h-8 w-8 place-items-center rounded-md hover:bg-brand-bg disabled:opacity-40"><ChevronRight size={16} /></button>
      </div>
    </div>
  )
}

export default Pagination
