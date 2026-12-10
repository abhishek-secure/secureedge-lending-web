import FormField from '../../../../components/forms/FormField'
import { useLookup } from '../../../../hooks/useLookup'
import { lookupPincode, PINCODE_PATTERN } from '../services/referenceDataService'

/** What the pincode master says about a pincode: [message, isProblem]. */
function pincodeStatus({ data, error, loading }, checkArea) {
  if (loading) return ['Checking pincode…', false]
  if (error) {
    return error.status === 404 ? ['Pincode not in the pincode master - the address cannot be saved', true]
      : ['Could not check the pincode right now', false]
  }
  if (!data) return [null, false]
  if (!data.active) return ['Pincode is inactive in the pincode master - the address cannot be saved', true]
  if (checkArea && data.negativeArea) return [`Negative area - new applications are not accepted${data.negativeReason ? ` (${data.negativeReason})` : ''}`, true]
  if (checkArea && !data.serviceable) return ['Outside the bank\'s service area - new applications are not accepted', true]
  const place = [data.city, data.district !== data.city ? data.district : null, data.stateName].filter(Boolean).join(', ')
  return [place, false]
}

/**
 * Current address of an applicant. City, district and state are not typed: the server takes them
 * from the pincode master. `prefix` is the server error path, e.g. "primaryApplicant.address".
 * `checkArea`: warn on negative-area / non-serviceable pincodes (the server applies these to the primary applicant only).
 */
function AddressFields({ value, onChange, errors = {}, prefix, required, checkArea }) {
  const set = (k, fix = (v) => v) => (e) => onChange({ ...value, [k]: fix(e.target.value) })
  const err = (k) => errors[`${prefix}.${k}`]
  const lookup = useLookup(value.pincode, (p) => PINCODE_PATTERN.test(p ?? ''), lookupPincode)
  const [pinMessage, pinProblem] = pincodeStatus(lookup, checkArea)
  const id = prefix.replace(/\./g, '-')
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Address line 1" name={`${id}-line1`} required={required} maxLength={200} placeholder="House / flat no., street"
        value={value.line1} onChange={set('line1')} error={err('line1')} className="sm:col-span-2" />
      <FormField label="Address line 2" name={`${id}-line2`} maxLength={200} placeholder="Area / locality"
        value={value.line2} onChange={set('line2')} error={err('line2')} />
      <FormField label="Landmark" name={`${id}-landmark`} maxLength={100} value={value.landmark} onChange={set('landmark')} error={err('landmark')} />
      <FormField label="Pincode" name={`${id}-pincode`} required={required} inputMode="numeric" maxLength={6} placeholder="6-digit pincode"
        value={value.pincode} onChange={set('pincode', (v) => v.replace(/\D/g, ''))}
        error={err('pincode') ?? (pinProblem ? pinMessage : null)}
        hint={pinMessage ?? 'City and state are filled from the pincode'} />
    </div>
  )
}

export default AddressFields
