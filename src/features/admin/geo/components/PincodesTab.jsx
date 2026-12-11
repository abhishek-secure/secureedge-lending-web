import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react'
import { Fragment, useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime } from '../../../../services/format'
import { CHANGE_STATUS_STYLE, deactivatePincode, MAX_RESULTS, pincodeChangeHistory, searchPincodes, STATES, upsertPincode } from '../services/geoMasterService'
import ConfirmModal from './ConfirmModal'
import NegativeAreaModal from './NegativeAreaModal'
import PincodeFormModal from './PincodeFormModal'

const pill = (cls, text) => <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${cls}`}>{text}</span>

/** Negative-area change history of one pincode (expanded row). */
function ChangeHistory({ pincode, who }) {
  const h = useAsync(() => pincodeChangeHistory(pincode), [pincode])
  if (h.loading) return <p className="text-[12.5px] text-brand-dim">Loading history…</p>
  if (h.error) return <Alert error={h.error} />
  if (!h.data.length) return <p className="text-[12.5px] text-brand-dim">No negative-area changes yet.</p>
  return (
    <ul className="space-y-2 text-[12.5px]">
      {h.data.map((c) => (
        <li key={c.id} className="flex flex-wrap items-baseline gap-x-2">
          {pill(CHANGE_STATUS_STYLE[c.status] ?? 'bg-brand-bg text-brand-slate', c.status === 'PENDING' ? 'Pending' : c.status === 'APPROVED' ? 'Approved' : 'Rejected')}
          <b>{c.negativeArea ? 'Mark negative' : 'Clear negative'}</b>
          <span>“{c.reason}”</span>
          <span className="text-brand-dim">asked by {who(c.requestedBy)}, {formatDateTime(c.requestedAt)}</span>
          {c.decidedBy && <span className="text-brand-dim">· decided by {who(c.decidedBy)}, {formatDateTime(c.decidedAt)}{c.decisionRemarks ? `: “${c.decisionRemarks}”` : ''}</span>}
        </li>
      ))}
    </ul>
  )
}

/** Pincode master: search, add / edit, deactivate / reactivate, request negative-area changes. */
function PincodesTab({ canManage, pendingByPincode, who, onChangeRequested, notify }) {
  const [draft, setDraft] = useState({ q: '', state: '', includeInactive: false })
  const [filters, setFilters] = useState(draft)
  const list = useAsync(() => searchPincodes(filters), [filters])
  const [open, setOpen] = useState(null)
  const [editing, setEditing] = useState(null) // { pincode } ; null pincode = new
  const [negative, setNegative] = useState(null)
  const [toggling, setToggling] = useState(null)

  const rows = list.data ?? []
  const saved = (p, wasEdit) => {
    setEditing(null)
    notify(`Pincode ${p.pincode} ${wasEdit ? 'updated' : 'added'}.`)
    list.reload()
  }
  const toggled = (p) => {
    setToggling(null)
    notify(`Pincode ${p.pincode} ${p.active ? 'reactivated' : 'deactivated'}.`)
    list.reload()
  }

  return (
    <>
      <Card bodyClassName="p-0">
        <form className="flex flex-wrap items-end gap-3 border-b border-brand-border p-4" onSubmit={(e) => { e.preventDefault(); setOpen(null); setFilters({ ...draft }) }}>
          <label className="min-w-[220px] flex-1 text-[12.5px] font-semibold">Pincode, city or district
            <input className="se-input mt-1.5" placeholder="e.g. 800 or Patna" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
          </label>
          <label className="w-56 text-[12.5px] font-semibold">State
            <select className="se-input mt-1.5" value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })}>
              <option value="">All states</option>
              {STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            </select>
          </label>
          <label className="mb-2.5 inline-flex items-center gap-2 text-[13px] font-medium">
            <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={draft.includeInactive} onChange={(e) => setDraft({ ...draft, includeInactive: e.target.checked })} />
            Include inactive
          </label>
          <Button type="submit" variant="secondary" icon={Search}>Search</Button>
          {canManage && <Button type="button" icon={Plus} onClick={() => setEditing({ pincode: null })}>Add pincode</Button>}
        </form>

        {list.loading && !list.data ? <Loader /> : list.error ? <div className="p-4"><Alert error={list.error} /></div> : !rows.length ? (
          <EmptyState title="No pincodes found">{filters.q || filters.state ? 'Try a shorter search or another state.' : null}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="pincode-table">
              <thead className="bg-brand-bg/60"><tr><th><span className="sr-only">Expand</span></th><th>Pincode</th><th>City / district</th><th>State</th><th>Lending</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((p) => {
                  const pending = pendingByPincode[p.pincode]
                  const isOpen = open === p.pincode
                  return (
                    <Fragment key={p.pincode}>
                      <tr className={`${canManage ? 'cursor-pointer hover:bg-brand-bg/40' : ''} ${p.active ? '' : 'text-brand-dim'}`} onClick={() => canManage && setOpen(isOpen ? null : p.pincode)}>
                        <td className="w-8 text-brand-dim">{canManage && (isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />)}</td>
                        <td className="font-mono font-semibold">{p.pincode}</td>
                        <td>{p.city}<p className="text-[11.5px] text-brand-dim">{p.district}</p></td>
                        <td>{p.stateName} <span className="text-brand-dim">({p.stateCode})</span></td>
                        <td className="!whitespace-normal">
                          <div className="flex flex-wrap gap-1.5">
                            {p.negativeArea ? pill('bg-brand-redSoft text-brand-redDark', 'Negative area')
                              : !p.serviceable ? pill('bg-brand-bg text-brand-slate', 'Not serviceable') : pill('bg-brand-greenSoft text-brand-green', 'Lendable')}
                            {p.negativeArea && !p.serviceable && pill('bg-brand-bg text-brand-slate', 'Not serviceable')}
                            {pending && pill('bg-brand-amberSoft text-[#B7791F]', `Pending: ${pending.negativeArea ? 'mark' : 'clear'} negative`)}
                          </div>
                          {p.negativeArea && p.negativeReason && <p className="mt-1 max-w-[280px] text-[11.5px] text-brand-slate">{p.negativeReason}</p>}
                        </td>
                        <td>{p.active ? pill('bg-brand-greenSoft text-brand-green', 'Active') : pill('bg-brand-bg text-brand-slate', 'Inactive')}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {canManage && (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="secondary" onClick={() => setEditing({ pincode: p })}>Edit</Button>
                              {!pending && <Button size="sm" variant="ghost" onClick={() => setNegative(p)}>{p.negativeArea ? 'Clear negative' : 'Mark negative'}</Button>}
                              <Button size="sm" variant="ghost" onClick={() => setToggling(p)}>{p.active ? 'Deactivate' : 'Reactivate'}</Button>
                            </div>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-brand-bg/30">
                          <td />
                          <td colSpan={6} className="!whitespace-normal py-3">
                            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-brand-slate">Negative-area history</p>
                            <ChangeHistory pincode={p.pincode} who={who} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {rows.length >= MAX_RESULTS && <p className="border-t border-brand-border px-4 py-2.5 text-[12px] text-brand-dim">Showing the first {MAX_RESULTS}. Narrow the search to see others.</p>}
          </div>
        )}
      </Card>

      {editing && <PincodeFormModal pincode={editing.pincode} onClose={() => setEditing(null)} onSaved={saved} />}
      {negative && <NegativeAreaModal pincode={negative} onClose={() => setNegative(null)}
        onRequested={(c) => { setNegative(null); onChangeRequested(c) }} />}
      {toggling && (
        <ConfirmModal title={`${toggling.active ? 'Deactivate' : 'Reactivate'} pincode ${toggling.pincode}`} confirmLabel={toggling.active ? 'Deactivate' : 'Reactivate'}
          danger={toggling.active} onClose={() => setToggling(null)} onDone={toggled}
          action={() => (toggling.active ? deactivatePincode(toggling.pincode)
            : upsertPincode(toggling.pincode, { city: toggling.city, district: toggling.district, stateCode: toggling.stateCode,
              stateName: toggling.stateName, serviceable: toggling.serviceable, active: true }))}>
          <p><b>{toggling.pincode}</b> · {toggling.city}, {toggling.district}, {toggling.stateName}</p>
          <p className="text-brand-slate">{toggling.active
            ? 'Address forms will warn staff when they enter it. Existing addresses are not changed.'
            : 'Address forms accept it again without a warning.'}</p>
        </ConfirmModal>
      )}
    </>
  )
}

export default PincodesTab
