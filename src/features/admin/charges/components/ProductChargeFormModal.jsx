import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { TEXT_MAX, TEXT_MIN } from '../../configChanges/services/configChangeService'
import { CALC_TYPES, requestUpsertProductCharge } from '../services/chargeTypeService'

const decimals = (v) => (String(v).split('.')[1] ?? '').length

/**
 * Request a charge on a product, or a change / reactivation of one (`charge` set). Same rules as the
 * backend: the charge must be active in the charge master (PCH-107); value 0+ with up to 4 decimals and
 * at most 100 for PERCENT (PCH-103); min / max 0+ with up to 2 decimals, min not above max (PCH-104).
 */
function ProductChargeFormModal({ product, charge, chargeTypes, existingCodes, onClose, onRequested }) {
  const isEdit = Boolean(charge)
  const [form, setForm] = useState({
    chargeCode: charge?.chargeCode ?? '',
    calcType: charge?.calcType ?? 'FLAT',
    value: charge ? String(charge.value) : '',
    minAmount: charge?.minAmount == null ? '' : String(charge.minAmount),
    maxAmount: charge?.maxAmount == null ? '' : String(charge.maxAmount),
    gstApplicable: charge ? charge.gstApplicable : true,
    reason: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const percent = form.calcType === 'PERCENT'
  // Only active charge-master entries not yet on this product can be added.
  const options = chargeTypes.filter((t) => t.active && !existingCodes.has(t.code)).map((t) => ({ code: t.code, label: `${t.name} (${t.code})` }))
  const chosenType = chargeTypes.find((t) => t.code === form.chargeCode)

  const v = Number(form.value)
  const min = form.minAmount === '' ? null : Number(form.minAmount)
  const max = form.maxAmount === '' ? null : Number(form.maxAmount)
  const problems = [
    form.value !== '' && (v < 0 || decimals(form.value) > 4) && 'Value must be 0 or more, with at most 4 decimals',
    percent && v > 100 && 'A percent cannot be above 100',
    ((min != null && (min < 0 || decimals(form.minAmount) > 2)) || (max != null && (max < 0 || decimals(form.maxAmount) > 2)))
      && 'Min and max must be 0 or more, with at most 2 decimals',
    min != null && max != null && min > max && 'Min cannot be above max',
  ].filter(Boolean)
  const complete = form.chargeCode && form.calcType && form.value !== ''
  const reasonOk = form.reason.trim().length >= TEXT_MIN

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const change = await requestUpsertProductCharge(product.id, form.chargeCode, {
        calcType: form.calcType,
        value: v,
        minAmount: percent ? min : null,
        maxAmount: percent ? max : null,
        gstApplicable: form.gstApplicable,
        reason: form.reason.trim(),
      })
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error?.fieldErrors?.() ?? {}
  const title = !isEdit ? `Add a charge to ${product.code}` : charge.active ? `Change ${charge.chargeCode}` : `Reactivate ${charge.chargeCode}`
  return (
    <Modal open title={title} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !reasonOk || problems.length > 0} onClick={save}>Send for approval</Button></>}>
      <div className="space-y-4">
        <Alert tone="info">This creates a change request. It goes live only after another admin approves it in Config approvals.</Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          {isEdit ? (
            <FormField label="Charge" name="chargeCode" value={chosenType ? `${chosenType.name} (${form.chargeCode})` : form.chargeCode}
              disabled readOnly className="sm:col-span-2" />
          ) : (
            <FormField label="Charge" name="chargeCode" as="select" required options={options} value={form.chargeCode}
              placeholder={options.length ? 'Select charge' : 'Every active charge type is already on this product'}
              onChange={(e) => {
                const t = chargeTypes.find((x) => x.code === e.target.value)
                setForm((f) => ({ ...f, chargeCode: e.target.value, gstApplicable: t ? t.gstDefault : f.gstApplicable }))
              }}
              error={fe.chargeCode} className="sm:col-span-2" hint="From the charge master; add a new type there first" />
          )}
          <FormField label="Calculation" name="calcType" as="select" required options={CALC_TYPES} placeholder="Select" value={form.calcType}
            onChange={set('calcType')} error={fe.calcType} />
          <FormField label={percent ? 'Percent (%)' : 'Amount (₹)'} name="value" type="number" min="0" step={percent ? '0.0001' : '0.01'} required
            value={form.value} onChange={set('value')} error={fe.value} hint={percent ? 'Up to 4 decimals, at most 100' : 'Before GST'} />
          {percent && (
            <>
              <FormField label="Minimum (₹)" name="minAmount" type="number" min="0" step="0.01" value={form.minAmount}
                onChange={set('minAmount')} error={fe.minAmount} hint="Optional floor" />
              <FormField label="Maximum (₹)" name="maxAmount" type="number" min="0" step="0.01" value={form.maxAmount}
                onChange={set('maxAmount')} error={fe.maxAmount} hint="Optional cap" />
            </>
          )}
        </div>
        <label className="inline-flex items-center gap-2 text-[13px] font-medium">
          <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.gstApplicable} onChange={set('gstApplicable')} />
          GST applies
        </label>
        {problems.map((p) => <Alert key={p}>{p}</Alert>)}
        <FormField label="Reason for the change" name="reason" required error={fe.reason}
          hint={`${form.reason.trim().length}/${TEXT_MAX} · at least ${TEXT_MIN} characters · shown to the approver`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={TEXT_MAX} value={form.reason} onChange={set('reason')} />
        </FormField>
        {error && !error.errors?.length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default ProductChargeFormModal
