import { ChevronDown, ChevronRight, Search } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import Pagination from '../../../../components/ui/Pagination'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime, humanize } from '../../../../services/format'
import { ENTITY_GROUPS, diffValues, entityLabel, searchAudit, showValue } from '../services/auditService'

const KIND = {
  added: ['Added', 'bg-brand-greenSoft text-brand-green'],
  removed: ['Removed', 'bg-brand-redSoft text-brand-redDark'],
  changed: ['Changed', 'bg-brand-blueSoft text-brand-blue'],
}

/** "maxAmount, name" or "5 fields" for the collapsed row. */
function changeSummary(changes) {
  if (!changes.length) return 'No field changes recorded'
  if (changes[0].field == null) return 'Value recorded'
  const names = changes.map((c) => c.field)
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3} more`
}

function ChangeTable({ changes }) {
  if (!changes.length) return <p className="text-[12.5px] text-brand-dim">No old or new values were recorded for this action.</p>
  return (
    <table className="w-full text-[12.5px]">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wide text-brand-dim">
          <th className="py-1.5 pr-4 font-semibold">Field</th><th className="py-1.5 pr-4 font-semibold">Before</th>
          <th className="py-1.5 pr-4 font-semibold">After</th><th className="py-1.5 font-semibold"><span className="sr-only">Change</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-brand-border">
        {changes.map((c) => {
          const [label, cls] = KIND[c.kind]
          return (
            <tr key={c.field ?? 'value'} className="align-top">
              <td className="py-1.5 pr-4 font-semibold">{c.field ?? 'Value'}</td>
              <td className="max-w-md break-all py-1.5 pr-4 font-mono text-brand-slate">{showValue(c.before)}</td>
              <td className="max-w-md break-all py-1.5 pr-4 font-mono">{showValue(c.after)}</td>
              <td className="py-1.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Who changed what and when, for one record type (and optionally one record). Read-only. */
function AuditTrailPage() {
  const [params, setParams] = useSearchParams()
  const type = params.get('type') ?? ''
  const id = params.get('id') ?? ''
  const page = Number(params.get('page') ?? 0)
  const [form, setForm] = useState({ type, id })
  const [expanded, setExpanded] = useState(() => new Set())

  const audit = useAsync(() => (type ? searchAudit({ entityType: type, entityId: id, page }) : Promise.resolve(null)), [type, id, page])
  const go = (next) => {
    setExpanded(new Set())
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== 0 && v != null)))
  }
  const submit = (e) => { e.preventDefault(); go({ type: form.type, id: form.id.trim() }) }
  const toggle = (key) => setExpanded((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n })
  const entries = audit.data?.content ?? []

  return (
    <>
      <PageHeader title="Audit trail" subtitle="Every change made in the system: who, when, from where, and the values before and after." />

      <Card bodyClassName="p-0">
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3 border-b border-brand-border p-4">
          <div>
            <label htmlFor="f-type" className="mb-1.5 block text-[12.5px] font-semibold">Record type <span className="text-brand-red">*</span></label>
            <select id="f-type" className="se-input w-64" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              <option value="">Select record type…</option>
              {ENTITY_GROUPS.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.types.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-id" className="mb-1.5 block text-[12.5px] font-semibold">Record ID</label>
            <input id="f-id" className="se-input w-40" inputMode="numeric" placeholder="All records" value={form.id}
              onChange={(e) => setForm((f) => ({ ...f, id: e.target.value.replace(/\D/g, '') }))} />
          </div>
          <Button type="submit" icon={Search} disabled={!form.type}>Search</Button>
          {(type || id) && (
            <Button type="button" variant="ghost" onClick={() => { setForm({ type: '', id: '' }); go({}) }}>Clear</Button>
          )}
        </form>

        {audit.error && <div className="p-4"><Alert error={audit.error} /></div>}
        {!type ? (
          <EmptyState title="Choose a record type">Pick what to look at, e.g. Users or Loan applications. Add a record ID to see one record&apos;s history.</EmptyState>
        ) : audit.loading ? <Loader /> : entries.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="se-table w-full">
                <thead className="bg-brand-bg/60">
                  <tr><th className="w-8"><span className="sr-only">Details</span></th><th>When</th><th>Action</th><th>Record</th>
                    <th>By</th><th>What changed</th></tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {entries.map((e) => {
                    const changes = diffValues(e.oldValue, e.newValue)
                    const isOpen = expanded.has(e.id)
                    return (
                      <Fragment key={e.id}>
                        <tr className="cursor-pointer hover:bg-brand-bg/40" onClick={() => toggle(e.id)}>
                          <td>
                            <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? 'Hide' : 'Show'} details of entry ${e.id}`}
                              onClick={(ev) => { ev.stopPropagation(); toggle(e.id) }}
                              className="grid h-7 w-7 place-items-center rounded-md text-brand-dim hover:bg-brand-bg">
                              {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                          </td>
                          <td>{formatDateTime(e.at)}</td>
                          <td><span className="rounded-full bg-brand-bg px-2.5 py-0.5 text-[11.5px] font-bold text-brand-ink">{humanize(e.action)}</span></td>
                          <td>
                            {entityLabel(e.entityType)}
                            <div className="text-[11.5px] text-brand-dim">ID {e.entityId ?? '—'}</div>
                          </td>
                          <td>
                            {e.username ?? 'System'}
                            <div className="text-[11.5px] text-brand-dim">{e.ip ?? '—'}</div>
                          </td>
                          <td className="max-w-xs whitespace-normal text-brand-slate">{changeSummary(changes)}</td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-brand-bg/40">
                            <td />
                            <td colSpan={5} className="whitespace-normal">
                              <ChangeTable changes={changes} />
                              <p className="mt-2 text-[11px] text-brand-dim">
                                Entry {e.id} · action {e.action}{e.userId != null && ` · user ID ${e.userId}`}{e.traceId && ` · Ref: ${e.traceId}`}
                              </p>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...audit.data} onChange={(p) => go({ type, id, page: p })} />
          </>
        ) : !audit.error && (
          <EmptyState title="No audit entries">
            {id ? `Nothing recorded for ${entityLabel(type)} ID ${id}. Check the ID, or clear it to see all ${entityLabel(type).toLowerCase()}.`
              : `Nothing recorded for ${entityLabel(type).toLowerCase()} yet.`}
          </EmptyState>
        )}
      </Card>
    </>
  )
}

export default AuditTrailPage
