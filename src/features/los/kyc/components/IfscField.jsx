import FormField from '../../../../components/forms/FormField'
import { useLookup } from '../../../../hooks/useLookup'
import { IFSC_PATTERN, lookupIfsc } from '../../applications/services/referenceDataService'

/** What the IFSC master says: [message, isProblem]. */
function ifscStatus({ data, error, loading }, code) {
  if (!code) return [null, false]
  if (code.length === 11 && !IFSC_PATTERN.test(code)) return ['Invalid IFSC format (4 letters, 0, then 6 letters/digits)', true]
  if (loading) return ['Checking IFSC…', false]
  if (error) {
    return error.status === 404 ? ['IFSC not in the IFSC master - check the code with the customer', true]
      : ['Could not check the IFSC right now', false]
  }
  if (!data) return [null, false]
  if (!data.active) return ['IFSC is inactive in the IFSC master', true]
  return [`${data.bankName} · ${data.branchName}${data.city ? `, ${data.city}` : ''}`, false]
}

/** IFSC input that shows the bank and branch from the IFSC master as the user types. */
function IfscField({ value, onChange, error, hint, ...props }) {
  const code = (value ?? '').trim().toUpperCase()
  const lookup = useLookup(code, (c) => IFSC_PATTERN.test(c), lookupIfsc)
  const [message, problem] = ifscStatus(lookup, code)
  return (
    <FormField label="IFSC" name="ifsc" maxLength={11} placeholder="SBIN0001234" value={value}
      onChange={(e) => onChange(e.target.value.toUpperCase().replace(/\s/g, ''))}
      error={error ?? (problem ? message : null)} hint={message ?? hint} {...props} />
  )
}

export default IfscField
