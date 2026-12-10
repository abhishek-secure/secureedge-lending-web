/** Form state helpers for PersonFields. */
export const EMPTY_ADDRESS = { line1: '', line2: '', landmark: '', pincode: '' }
export const EMPTY_PERSON = { name: '', dob: '', pan: '', mobile: '', email: '', employmentType: '', employer: '', monthlyIncome: '',
  address: EMPTY_ADDRESS }

const isBlankAddress = (a) => !a || Object.values(a).every((v) => !String(v ?? '').trim())

/** Address in the API shape, or null when nothing was typed (it is optional for co-applicants). */
const toAddressPayload = (a) => (isBlankAddress(a) ? null : {
  line1: a.line1.trim(),
  line2: a.line2.trim() || null,
  landmark: a.landmark.trim() || null,
  pincode: a.pincode.trim(),
})

/** Converts form strings to the API shape (blank -> null, numbers parsed). */
export const toPersonPayload = (p) => ({
  name: p.name.trim(),
  dob: p.dob || null,
  pan: p.pan.trim(),
  mobile: p.mobile.trim(),
  email: p.email.trim() || null,
  employmentType: p.employmentType || null,
  employer: p.employer.trim() || null,
  monthlyIncome: p.monthlyIncome === '' ? null : Number(p.monthlyIncome),
  address: toAddressPayload(p.address),
})

/**
 * Address checks the server would only make at submission (LOS-114) or not per field.
 * Returns server-style field errors keyed `${prefix}.address.x`.
 */
export function addressErrors(p, prefix, required) {
  const a = p.address
  if (!required && isBlankAddress(a)) return {}
  const e = {}
  const line1 = a.line1.trim()
  if (!line1) e[`${prefix}.address.line1`] = required ? 'Current address is required' : 'Address line 1 is required when an address is given'
  else if (line1.length < 3) e[`${prefix}.address.line1`] = 'At least 3 characters'
  if (!a.pincode.trim()) e[`${prefix}.address.pincode`] = 'Pincode is required'
  else if (!/^[1-9][0-9]{5}$/.test(a.pincode)) e[`${prefix}.address.pincode`] = '6 digits, not starting with 0'
  return e
}
