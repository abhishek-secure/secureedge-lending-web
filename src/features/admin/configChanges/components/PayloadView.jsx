/** "maxAmount" / "max_amount" -> "Max amount". */
const label = (key) => key.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

function Value({ v }) {
  if (v === null || v === undefined || v === '') return <span className="text-brand-dim">—</span>
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) {
    if (!v.length) return <span className="text-brand-dim">None</span>
    if (v.every(isObject)) return <RowsTable rows={v} />
    return v.map(String).join(', ')
  }
  if (isObject(v)) return <PayloadView payload={v} nested />
  return <span className="break-words">{String(v)}</span>
}

/** A list of objects (bands, items, slabs…) as a compact table. */
function RowsTable({ rows }) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-[12px]">
        <thead>
          <tr className="text-left text-[10.5px] uppercase tracking-wide text-brand-dim">
            {cols.map((c) => <th key={c} className="py-1 pr-3 font-semibold">{label(c)}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-border">
          {rows.map((r, i) => (
            <tr key={i}>{cols.map((c) => <td key={c} className="py-1 pr-3 align-top"><Value v={r[c]} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Proposed configuration values (a change request's JSON payload) as readable label / value rows. */
function PayloadView({ payload, nested = false }) {
  if (payload == null) return <p className="text-[12.5px] text-brand-dim">No values (the row is deactivated).</p>
  if (!isObject(payload)) return <Value v={payload} />
  const entries = Object.entries(payload)
  if (!entries.length) return <span className="text-brand-dim">—</span>
  return (
    <dl className={`grid gap-x-6 gap-y-2 text-[12.5px] ${nested ? 'grid-cols-[minmax(110px,auto)_1fr]' : 'grid-cols-[minmax(160px,auto)_1fr]'}`}>
      {entries.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-semibold text-brand-slate">{label(k)}</dt>
          <dd className="min-w-0"><Value v={v} /></dd>
        </div>
      ))}
    </dl>
  )
}

export default PayloadView
