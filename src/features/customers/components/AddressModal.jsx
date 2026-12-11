import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Modal from '../../../components/ui/Modal'
import { ApiError } from '../../../services/apiClient'
import AddressFields from '../../los/applications/components/AddressFields'
import { PINCODE_PATTERN } from '../../los/applications/services/referenceDataService'
import { ADDRESS_REASON_MAX, ADDRESS_TYPES, saveAddress } from '../services/customerService'

const clean = (s) => (s ?? '').trim().replace(/\s+/g, ' ')

/** Add or change one of the customer's addresses. A change (not a first entry) needs a reason. */
function AddressModal({ customerId, type, address, onClose, onSaved }) {
  const isEdit = Boolean(address)
  const label = ADDRESS_TYPES.find((t) => t.code === type)?.label ?? type
  const [value, setValue] = useState({ line1: address?.line1 ?? '', line2: address?.line2 ?? '', landmark: address?.landmark ?? '', pincode: address?.pincode ?? '' })
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const line1 = clean(value.line1)
  const changed = !isEdit || ['line1', 'line2', 'landmark', 'pincode'].some((k) => clean(value[k]) !== clean(address[k]))
  const problems = [line1 && (line1.length < 3) && 'Address line 1: at least 3 characters'].filter(Boolean)
  const complete = line1 && PINCODE_PATTERN.test(value.pincode) && (!isEdit || reason.trim())

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const saved = await saveAddress(customerId, type, { line1, line2: clean(value.line2) || null, landmark: clean(value.landmark) || null,
        pincode: value.pincode, reason: reason.trim() || null })
      onSaved(saved, isEdit)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error instanceof ApiError ? error.fieldErrors() : {}
  const fieldErrors = Object.fromEntries(Object.entries(fe).map(([k, v]) => [`address.${k}`, v]))
  return (
    <Modal open title={`${isEdit ? 'Change' : 'Add'} ${label.toLowerCase()}`} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !changed || problems.length > 0} onClick={save}>Save address</Button></>}>
      <div className="space-y-4">
        <AddressFields value={value} onChange={setValue} errors={fieldErrors} prefix="address" required />
        {isEdit && (
          <FormField label="Reason for the change" name="reason" required error={fe.reason} hint={`${reason.length}/${ADDRESS_REASON_MAX} · kept in the audit trail`}>
            <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={ADDRESS_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer moved; new rent agreement seen" />
          </FormField>
        )}
        {problems.map((p) => <Alert key={p}>{p}</Alert>)}
        {error && !Object.keys(fe).length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default AddressModal
