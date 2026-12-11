import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { ApiError } from '../../../../services/apiClient'
import { LIMITS, PINCODE_RULE, searchPincodes, stateName, STATES, upsertPincode } from '../services/geoMasterService'

const toForm = (p) => ({
  pincode: p?.pincode ?? '', city: p?.city ?? '', district: p?.district ?? '', stateCode: p?.stateCode ?? '',
  stateName: p?.stateName ?? '', serviceable: p ? p.serviceable : true, active: p ? p.active : true,
})

/**
 * Add a pincode, or change city / district / state / serviceable / active of one (saved directly, no approval).
 * The negative-area flag is not here: it needs another admin's approval (NegativeAreaModal).
 */
function PincodeFormModal({ pincode, onClose, onSaved }) {
  const isEdit = Boolean(pincode)
  const [form, setForm] = useState(toForm(pincode))
  const [exists, setExists] = useState(null) // pincode found when adding
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const set = (k, fn = (v) => v) => (e) => setForm((f) => ({ ...f, [k]: fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value) }))
  const setState = (e) => {
    const code = e.target.value
    setForm((f) => ({ ...f, stateCode: code, stateName: stateName(code) ?? f.stateName }))
  }
  const checkExisting = async () => {
    setExists(null)
    if (isEdit || !PINCODE_RULE.test(form.pincode)) return
    try {
      const rows = await searchPincodes({ q: form.pincode, includeInactive: true })
      setExists(rows.find((r) => r.pincode === form.pincode) ?? null)
    } catch { /* the save will report it */ }
  }

  const problems = [
    form.pincode && !PINCODE_RULE.test(form.pincode) && 'Pincode: 6 digits, cannot start with 0',
    exists && `${exists.pincode} is already in the master (${exists.city}, ${exists.stateName}${exists.active ? '' : ', inactive'}). Edit it from the list instead.`,
  ].filter(Boolean)
  const complete = form.pincode && form.city.trim() && form.district.trim() && form.stateCode && form.stateName.trim()
  const changed = !isEdit || ['city', 'district', 'stateCode', 'stateName', 'serviceable', 'active']
    .some((k) => (typeof form[k] === 'string' ? form[k].trim() : form[k]) !== pincode[k])

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const saved = await upsertPincode(form.pincode, { city: form.city.trim(), district: form.district.trim(), stateCode: form.stateCode,
        stateName: form.stateName.trim(), serviceable: form.serviceable, active: form.active })
      onSaved(saved, isEdit)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error instanceof ApiError ? error.fieldErrors() : {}
  const stateOptions = STATES.some((s) => s.code === form.stateCode) || !form.stateCode ? STATES : [...STATES, { code: form.stateCode, name: form.stateName }]
  return (
    <Modal open title={isEdit ? `Edit pincode ${pincode.pincode}` : 'Add pincode'} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !changed || problems.length > 0} onClick={save}>{isEdit ? 'Save changes' : 'Add pincode'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Pincode" name="pincode" required inputMode="numeric" maxLength={6} disabled={isEdit} value={form.pincode}
            onChange={set('pincode', (v) => v.replace(/\D/g, ''))} onBlur={checkExisting} error={fe.pincode} hint="6 digits" />
          <FormField label="City" name="city" required maxLength={LIMITS.city} value={form.city} onChange={set('city')} error={fe.city} />
          <FormField label="District" name="district" required maxLength={LIMITS.district} value={form.district} onChange={set('district')} error={fe.district} />
          <FormField label="State" name="stateCode" as="select" required placeholder="Select state" value={form.stateCode} onChange={setState}
            error={fe.stateCode} options={stateOptions.map((s) => ({ code: s.code, label: `${s.name} (${s.code})` }))} />
        </div>
        <div className="space-y-2.5">
          <label className="flex items-start gap-2.5 text-[13px]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={form.serviceable} onChange={set('serviceable')} />
            <span><b>Serviceable</b><span className="block text-[12px] text-brand-dim">When off, applications whose primary applicant lives here cannot be created or submitted.</span></span>
          </label>
          {isEdit && (
            <label className="flex items-start gap-2.5 text-[13px]">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={form.active} onChange={set('active')} />
              <span><b>Active</b><span className="block text-[12px] text-brand-dim">Inactive pincodes are not offered in address forms.</span></span>
            </label>
          )}
        </div>
        {isEdit && <p className="text-[12px] text-brand-dim">Negative area is changed separately from the list; it needs another admin&apos;s approval.</p>}
        {problems.map((p) => <Alert key={p}>{p}</Alert>)}
        {error && !Object.keys(fe).length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default PincodeFormModal
