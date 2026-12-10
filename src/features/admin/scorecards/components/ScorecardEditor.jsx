import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { TEXT_MAX, TEXT_MIN } from '../../configChanges/services/configChangeService'
import { todayIso } from '../../products/services/productAdminService'
import { DECISIONS, EMPTY_BAND, PARAMS, requestNewVersion, scorecardProblems, toSpec } from '../services/scorecardService'

const cell = 'se-input h-9 px-2 text-[12.5px]'

/**
 * Request a new scorecard, or a new version of one (`initial` prefilled from the version it is based on; code and
 * product locked). `latestFrom(code, productCode)` returns the latest version's start date for the date rule.
 */
function ScorecardEditor({ initial, isNewVersion, products, latestFrom, onClose, onRequested }) {
  const [form, setForm] = useState(initial)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [touched, setTouched] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: k === 'code' ? e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') : e.target.value }))
  const setParam = (i, patch) => setForm((f) => ({ ...f, params: f.params.map((p, j) => (j === i ? { ...p, ...patch } : p)) }))
  const setBand = (i, j, patch) => setParam(i, { bands: form.params[i].bands.map((b, k) => (k === j ? { ...b, ...patch } : b)) })
  const setGrade = (i, patch) => setForm((f) => ({ ...f, grades: f.grades.map((g, j) => (j === i ? { ...g, ...patch } : g)) }))

  const today = todayIso()
  const problems = scorecardProblems(form, { today, latestFrom: latestFrom(form.code, form.productCode || null) })
  const totalWeight = form.params.reduce((s, p) => s + (Number(p.weight) || 0), 0)
  const reasonOk = reason.trim().length >= TEXT_MIN
  const usedParams = new Set(form.params.map((p) => p.paramCode))

  const save = async () => {
    setTouched(true)
    if (problems.length || !reasonOk) return
    setBusy(true); setError(null)
    try {
      onRequested(await requestNewVersion(toSpec(form), reason.trim()))
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open title={isNewVersion ? `New version of ${form.code}` : 'New scorecard'} onClose={onClose} busy={busy} width="max-w-5xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!reasonOk} onClick={save}>Send for approval</Button></>}>
      <div className="space-y-5">
        <Alert tone="info">
          Versions are never edited: this sends a new version for approval. Its version number is given when another admin approves it.
        </Alert>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Code" name="code" required maxLength={30} value={form.code} onChange={set('code')} disabled={isNewVersion}
            placeholder="e.g. STD_RETAIL" />
          <FormField label="Applies to" name="productCode" as="select" value={form.productCode} onChange={set('productCode')} disabled={isNewVersion}
            placeholder="Default (every product without its own)" options={products.map((p) => ({ code: p.code, label: `${p.code} · ${p.name}` }))} />
          <FormField label="Effective from" name="effectiveFrom" type="date" required min={today} value={form.effectiveFrom} onChange={set('effectiveFrom')}
            hint="Today or later, after the latest version's start" />
          <FormField label="Description" name="description" maxLength={200} value={form.description} onChange={set('description')} className="sm:col-span-3" />
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold">Parameters <span className={`ml-2 text-[12px] ${totalWeight === 100 ? 'text-brand-green' : 'text-brand-redDark'}`}>weights {totalWeight}/100</span></h3>
            <Button size="sm" variant="secondary" icon={Plus} disabled={form.params.length >= PARAMS.length}
              onClick={() => setForm((f) => ({ ...f, params: [...f.params, { paramCode: '', weight: '', bands: [{ ...EMPTY_BAND, from: '0' }] }] }))}>Add parameter</Button>
          </div>
          <div className="space-y-4">
            {form.params.map((p, i) => {
              const nullable = PARAMS.find((x) => x.code === p.paramCode)?.nullable
              return (
                <div key={i} className="rounded-lg border border-brand-border p-3">
                  <div className="mb-3 flex flex-wrap items-end gap-3">
                    <FormField label="Parameter" name={`param-${i}`} as="select" required value={p.paramCode} className="min-w-[240px]"
                      options={PARAMS.filter((x) => x.code === p.paramCode || !usedParams.has(x.code)).map((x) => ({ code: x.code, label: x.label }))}
                      onChange={(e) => setParam(i, { paramCode: e.target.value })} />
                    <FormField label="Weight" name={`weight-${i}`} type="number" min="1" max="100" required value={p.weight} className="w-28"
                      onChange={(e) => setParam(i, { weight: e.target.value })} />
                    {nullable && <p className="pb-2 text-[11.5px] text-brand-dim">Needs a band for a missing value (no bureau hit)</p>}
                    <Button size="sm" variant="ghost" icon={Trash2} className="ml-auto" disabled={form.params.length === 1}
                      onClick={() => setForm((f) => ({ ...f, params: f.params.filter((_, j) => j !== i) }))}>Remove</Button>
                  </div>
                  <table className="w-full text-[12.5px]">
                    <thead><tr className="text-left text-[11px] uppercase tracking-wide text-brand-dim">
                      <th className="pb-1 pr-2 font-semibold">From (≥)</th><th className="pb-1 pr-2 font-semibold">To (&lt;)</th>
                      <th className="pb-1 pr-2 font-semibold">Missing value</th><th className="pb-1 pr-2 font-semibold">Points</th>
                      <th className="pb-1 pr-2 font-semibold">Label</th><th className="pb-1"><span className="sr-only">Remove</span></th></tr></thead>
                    <tbody>
                      {p.bands.map((b, j) => (
                        <tr key={j}>
                          <td className="py-1 pr-2"><input className={cell} type="number" aria-label="From" value={b.from} disabled={b.forMissing}
                            onChange={(e) => setBand(i, j, { from: e.target.value })} /></td>
                          <td className="py-1 pr-2"><input className={cell} type="number" aria-label="To" value={b.to} disabled={b.forMissing}
                            placeholder="no limit" onChange={(e) => setBand(i, j, { to: e.target.value })} /></td>
                          <td className="py-1 pr-2 text-center"><input type="checkbox" className="h-4 w-4 accent-brand-red" aria-label="Band for a missing value"
                            checked={b.forMissing} onChange={(e) => setBand(i, j, { forMissing: e.target.checked, from: '', to: '' })} /></td>
                          <td className="py-1 pr-2"><input className={`${cell} w-20`} type="number" min="0" max="100" aria-label="Points" value={b.points}
                            onChange={(e) => setBand(i, j, { points: e.target.value })} /></td>
                          <td className="py-1 pr-2"><input className={cell} maxLength={40} aria-label="Label" value={b.label}
                            placeholder={b.forMissing ? 'e.g. No hit' : 'e.g. 750 and above'} onChange={(e) => setBand(i, j, { label: e.target.value })} /></td>
                          <td className="py-1"><button type="button" className="text-brand-dim hover:text-brand-redDark disabled:opacity-40" aria-label="Remove band"
                            disabled={p.bands.length === 1} onClick={() => setParam(i, { bands: p.bands.filter((_, k) => k !== j) })}><Trash2 size={15} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button type="button" className="mt-2 text-[12.5px] font-semibold text-brand-blue hover:underline"
                    onClick={() => setParam(i, { bands: [...p.bands, { ...EMPTY_BAND }] })}>+ Add band</button>
                </div>
              )
            })}
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold">Grades <span className="ml-2 text-[12px] font-normal text-brand-dim">the weighted total (0-100) picks the highest grade it reaches</span></h3>
            <Button size="sm" variant="secondary" icon={Plus}
              onClick={() => setForm((f) => ({ ...f, grades: [...f.grades, { grade: '', minScore: '', decision: 'NORMAL', roiPremium: '0' }] }))}>Add grade</Button>
          </div>
          <table className="w-full text-[12.5px]">
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-brand-dim">
              <th className="pb-1 pr-2 font-semibold">Grade</th><th className="pb-1 pr-2 font-semibold">Min score</th>
              <th className="pb-1 pr-2 font-semibold">Decision</th><th className="pb-1 pr-2 font-semibold">ROI premium (% points)</th><th className="pb-1"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {form.grades.map((g, i) => (
                <tr key={i}>
                  <td className="py-1 pr-2"><input className={`${cell} w-20`} maxLength={2} aria-label="Grade" value={g.grade}
                    onChange={(e) => setGrade(i, { grade: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} /></td>
                  <td className="py-1 pr-2"><input className={`${cell} w-28`} type="number" min="0" max="100" step="0.01" aria-label="Min score" value={g.minScore}
                    onChange={(e) => setGrade(i, { minScore: e.target.value })} /></td>
                  <td className="py-1 pr-2"><select className={cell} aria-label="Decision" value={g.decision} onChange={(e) => setGrade(i, { decision: e.target.value })}>
                    {DECISIONS.map((d) => <option key={d.code} value={d.code}>{d.label}</option>)}</select></td>
                  <td className="py-1 pr-2"><input className={`${cell} w-32`} type="number" min="0" step="0.01" aria-label="ROI premium" value={g.roiPremium}
                    onChange={(e) => setGrade(i, { roiPremium: e.target.value })} /></td>
                  <td className="py-1"><button type="button" className="text-brand-dim hover:text-brand-redDark disabled:opacity-40" aria-label="Remove grade"
                    disabled={form.grades.length === 1} onClick={() => setForm((f) => ({ ...f, grades: f.grades.filter((_, j) => j !== i) }))}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {(touched || form !== initial) && problems.length > 0 && (
          <Alert>
            <p className="mb-1 font-semibold">Fix before sending:</p>
            <ul className="list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </Alert>
        )}
        <FormField label="Reason for the new version" name="reason" required
          hint={`${reason.trim().length}/${TEXT_MAX} · at least ${TEXT_MIN} characters · shown to the approver`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={TEXT_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default ScorecardEditor
