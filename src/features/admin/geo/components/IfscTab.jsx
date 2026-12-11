import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import { IFSC_PATTERN, lookupIfsc } from '../../../los/applications/services/referenceDataService'
import { deactivateIfsc, MAX_RESULTS, searchIfsc, upsertIfsc } from '../services/geoMasterService'
import ConfirmModal from './ConfirmModal'
import IfscFormModal from './IfscFormModal'

const pill = (cls, text) => <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${cls}`}>{text}</span>

/**
 * IFSC master. Search by bank (code or name) and/or city / branch, or by an exact IFSC. The backend search
 * returns active entries only, so an exact IFSC is looked up directly (that also finds inactive ones).
 */
function IfscTab({ canManage, notify }) {
  const [draft, setDraft] = useState({ code: '', bank: '', place: '' })
  const [state, setState] = useState({ rows: null, loading: false, error: null, searched: null })
  const [editing, setEditing] = useState(null) // { ifsc } ; null = new
  const [toggling, setToggling] = useState(null)

  const code = draft.code.trim().toUpperCase()
  const canSearch = IFSC_PATTERN.test(code) || draft.bank.trim() || draft.place.trim()

  const run = async (q = draft) => {
    const exact = q.code.trim().toUpperCase()
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      let rows
      if (IFSC_PATTERN.test(exact)) {
        rows = await lookupIfsc(exact).then((r) => [r]).catch((e) => { if (e.status === 404) return []; throw e })
      } else rows = await searchIfsc(q)
      setState({ rows, loading: false, error: null, searched: { ...q } })
    } catch (e) { setState({ rows: null, loading: false, error: e, searched: { ...q } }) }
  }
  const refresh = () => state.searched && run(state.searched)
  const saved = (i, wasEdit) => {
    setEditing(null)
    notify(`IFSC ${i.ifsc} ${wasEdit ? 'updated' : 'added'}.`)
    if (state.searched) refresh()
    else { const q = { code: i.ifsc, bank: '', place: '' }; setDraft(q); run(q) }
  }
  const toggled = (i) => { setToggling(null); notify(`IFSC ${i.ifsc} ${i.active ? 'reactivated' : 'deactivated'}.`); refresh() }

  const rows = state.rows ?? []
  return (
    <>
      <Card bodyClassName="p-0">
        <form className="flex flex-wrap items-end gap-3 border-b border-brand-border p-4" onSubmit={(e) => { e.preventDefault(); if (canSearch) run() }}>
          <label className="w-44 text-[12.5px] font-semibold">Exact IFSC
            <input className="se-input mt-1.5 font-mono uppercase" maxLength={11} placeholder="SBIN0001234" value={draft.code}
              onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
          </label>
          <span className="mb-2.5 text-[12px] text-brand-dim">or</span>
          <label className="min-w-[180px] flex-1 text-[12.5px] font-semibold">Bank code or name
            <input className="se-input mt-1.5" placeholder="e.g. SBIN or State Bank" disabled={IFSC_PATTERN.test(code)} value={draft.bank} onChange={(e) => setDraft({ ...draft, bank: e.target.value })} />
          </label>
          <label className="min-w-[180px] flex-1 text-[12.5px] font-semibold">City or branch
            <input className="se-input mt-1.5" placeholder="e.g. Patna" disabled={IFSC_PATTERN.test(code)} value={draft.place} onChange={(e) => setDraft({ ...draft, place: e.target.value })} />
          </label>
          <Button type="submit" variant="secondary" icon={Search} disabled={!canSearch} loading={state.loading}>Search</Button>
          {canManage && <Button type="button" icon={Plus} onClick={() => setEditing({ ifsc: null })}>Add IFSC</Button>}
        </form>

        {state.loading && !state.rows ? <Loader /> : state.error ? <div className="p-4"><Alert error={state.error} /></div> : !state.searched ? (
          <EmptyState title="Search the IFSC master">Enter an exact IFSC, or a bank and / or a city or branch. Searches by bank or place show active IFSCs only.</EmptyState>
        ) : !rows.length ? (
          <EmptyState title="No IFSCs found">{IFSC_PATTERN.test(state.searched.code) ? `${state.searched.code} is not in the master.` : 'Try a shorter bank name or place.'}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="ifsc-table">
              <thead className="bg-brand-bg/60"><tr><th>IFSC</th><th>Bank</th><th>Branch</th><th>City / state</th><th>MICR</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((i) => (
                  <tr key={i.ifsc} className={i.active ? '' : 'text-brand-dim'}>
                    <td className="font-mono font-semibold">{i.ifsc}</td>
                    <td>{i.bankName}<p className="text-[11.5px] text-brand-dim">{i.bankCode}</p></td>
                    <td className="!whitespace-normal">{i.branchName}{i.address && <p className="max-w-[260px] text-[11.5px] text-brand-dim">{i.address}</p>}</td>
                    <td>{i.city}{i.district && i.district !== i.city ? `, ${i.district}` : ''}<p className="text-[11.5px] text-brand-dim">{i.stateName}</p></td>
                    <td className="font-mono text-[12px]">{i.micr || <span className="text-brand-dim">—</span>}</td>
                    <td>{i.active ? pill('bg-brand-greenSoft text-brand-green', 'Active') : pill('bg-brand-bg text-brand-slate', 'Inactive')}</td>
                    <td>
                      {canManage && (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => setEditing({ ifsc: i })}>Edit</Button>
                          <Button size="sm" variant="ghost" onClick={() => setToggling(i)}>{i.active ? 'Deactivate' : 'Reactivate'}</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length >= MAX_RESULTS && <p className="border-t border-brand-border px-4 py-2.5 text-[12px] text-brand-dim">Showing the first {MAX_RESULTS}. Narrow the search to see others.</p>}
          </div>
        )}
      </Card>

      {editing && <IfscFormModal ifsc={editing.ifsc} onClose={() => setEditing(null)} onSaved={saved}
        onOpenExisting={(i) => setEditing({ ifsc: i })} />}
      {toggling && (
        <ConfirmModal title={`${toggling.active ? 'Deactivate' : 'Reactivate'} IFSC ${toggling.ifsc}`} confirmLabel={toggling.active ? 'Deactivate' : 'Reactivate'}
          danger={toggling.active} onClose={() => setToggling(null)} onDone={toggled}
          action={() => (toggling.active ? deactivateIfsc(toggling.ifsc)
            : upsertIfsc(toggling.ifsc, { bankName: toggling.bankName, branchName: toggling.branchName, address: toggling.address,
              city: toggling.city, district: toggling.district, stateName: toggling.stateName, micr: toggling.micr, active: true }))}>
          <p><b>{toggling.ifsc}</b> · {toggling.bankName}, {toggling.branchName}, {toggling.city}</p>
          <p className="text-brand-slate">{toggling.active
            ? 'Use this for merged or closed bank branches. Penny drop, mandates, disbursal and branch setup will refuse it. Accounts already verified are not changed.'
            : 'It can be used again for penny drop, mandates, disbursal and branch setup.'}</p>
        </ConfirmModal>
      )}
    </>
  )
}

export default IfscTab
