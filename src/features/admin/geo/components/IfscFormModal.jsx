import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { ApiError } from '../../../../services/apiClient'
import { IFSC_PATTERN, lookupIfsc } from '../../../los/applications/services/referenceDataService'
import { LIMITS, MICR_RULE, STATES, upsertIfsc } from '../services/geoMasterService'

const FIELDS = ['bankName', 'branchName', 'address', 'city', 'district', 'stateName', 'micr']
const toForm = (i) => ({ ifsc: i?.ifsc ?? '', ...Object.fromEntries(FIELDS.map((k) => [k, i?.[k] ?? ''])), active: i ? i.active : true })

/** Add an IFSC or change one (saved directly; normally the master is refreshed from the RBI file). */
function IfscFormModal({ ifsc, onClose, onSaved, onOpenExisting }) {
  const isEdit = Boolean(ifsc)
  const [form, setForm] = useState(toForm(ifsc))
  const [exists, setExists] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const set = (k, fn = (v) => v) => (e) => setForm((f) => ({ ...f, [k]: fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value) }))
  const checkExisting = async () => {
    setExists(null)
    if (isEdit || !IFSC_PATTERN.test(form.ifsc)) return
    try { setExists(await lookupIfsc(form.ifsc)) } catch { /* 404 = new IFSC */ }
  }

  const problems = [
    form.ifsc && !IFSC_PATTERN.test(form.ifsc) && 'IFSC: 4 letters, then 0, then 6 letters or digits (e.g. SBIN0001234)',
    form.micr && !MICR_RULE.test(form.micr) && 'MICR: 9 digits',
  ].filter(Boolean)
  const complete = form.ifsc && form.bankName.trim() && form.branchName.trim() && form.city.trim() && form.stateName.trim()
  const changed = !isEdit || form.active !== ifsc.active || FIELDS.some((k) => form[k].trim() !== (ifsc[k] ?? ''))

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const body = Object.fromEntries(FIELDS.map((k) => [k, form[k].trim() || null]))
      onSaved(await upsertIfsc(form.ifsc, { ...body, active: form.active }), isEdit)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error instanceof ApiError ? error.fieldErrors() : {}
  return (
    <Modal open title={isEdit ? `Edit IFSC ${ifsc.ifsc}` : 'Add IFSC'} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !changed || exists || problems.length > 0} onClick={save}>{isEdit ? 'Save changes' : 'Add IFSC'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="IFSC" name="ifsc" required maxLength={11} disabled={isEdit} value={form.ifsc}
            onChange={set('ifsc', (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))} onBlur={checkExisting} error={fe.ifsc}
            hint={form.ifsc.length >= 4 ? `Bank code ${form.ifsc.slice(0, 4)}` : '11 characters, e.g. SBIN0001234'} />
          <FormField label="MICR" name="micr" inputMode="numeric" maxLength={9} value={form.micr}
            onChange={set('micr', (v) => v.replace(/\D/g, ''))} error={fe.micr} hint="Optional, 9 digits" />
          <FormField label="Bank name" name="bankName" required maxLength={LIMITS.bankName} value={form.bankName} onChange={set('bankName')} error={fe.bankName} />
          <FormField label="Branch name" name="branchName" required maxLength={LIMITS.branchName} value={form.branchName} onChange={set('branchName')} error={fe.branchName} />
        </div>
        <FormField label="Address" name="address" maxLength={LIMITS.address} value={form.address} onChange={set('address')} error={fe.address} hint="Optional" />
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="City" name="city" required maxLength={LIMITS.city} value={form.city} onChange={set('city')} error={fe.city} />
          <FormField label="District" name="district" maxLength={LIMITS.district} value={form.district} onChange={set('district')} error={fe.district} hint="Optional" />
          <FormField label="State" name="stateName" required maxLength={LIMITS.stateName} list="ifsc-states" value={form.stateName} onChange={set('stateName')} error={fe.stateName} />
          <datalist id="ifsc-states">{STATES.map((s) => <option key={s.code} value={s.name} />)}</datalist>
        </div>
        {isEdit && (
          <label className="flex items-start gap-2.5 text-[13px]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={form.active} onChange={set('active')} />
            <span><b>Active</b><span className="block text-[12px] text-brand-dim">Inactive IFSCs (merged or closed branches) are refused for penny drop, mandates, disbursal and branch setup.</span></span>
          </label>
        )}
        {exists && (
          <Alert>
            {exists.ifsc} is already in the master ({exists.bankName}, {exists.branchName}{exists.active ? '' : ', inactive'}).{' '}
            <button type="button" className="font-semibold underline" onClick={() => onOpenExisting(exists)}>Edit it instead</button>
          </Alert>
        )}
        {problems.map((p) => <Alert key={p}>{p}</Alert>)}
        {error && !Object.keys(fe).length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default IfscFormModal
