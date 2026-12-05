import FormField from '../../../../components/forms/FormField'

/**
 * Applicant fields shared by "new application" and "add co-applicant".
 * `prefix` is the field path in server errors, e.g. "primaryApplicant" or "person".
 */
function PersonFields({ value, onChange, errors = {}, prefix, employmentTypes = [] }) {
  const set = (k) => (e) => onChange({ ...value, [k]: k === 'pan' ? e.target.value.toUpperCase() : e.target.value })
  const err = (k) => errors[`${prefix}.${k}`]
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Full name (as per PAN)" name={`${prefix}-name`} required value={value.name} onChange={set('name')} error={err('name')} />
      <FormField label="Date of birth" name={`${prefix}-dob`} type="date" required value={value.dob} onChange={set('dob')} error={err('dob')} />
      <FormField label="PAN" name={`${prefix}-pan`} required maxLength={10} placeholder="ABCDE1234F" value={value.pan} onChange={set('pan')}
        error={err('pan')} hint="Stored encrypted; shown masked after saving" />
      <FormField label="Mobile" name={`${prefix}-mobile`} required inputMode="numeric" maxLength={10} placeholder="10-digit mobile"
        value={value.mobile} onChange={set('mobile')} error={err('mobile')} />
      <FormField label="Email" name={`${prefix}-email`} type="email" value={value.email} onChange={set('email')} error={err('email')} />
      <FormField label="Employment type" name={`${prefix}-employmentType`} as="select" options={employmentTypes}
        value={value.employmentType} onChange={set('employmentType')} error={err('employmentType')} />
      <FormField label="Employer / business name" name={`${prefix}-employer`} value={value.employer} onChange={set('employer')} error={err('employer')} />
      <FormField label="Net monthly income (₹)" name={`${prefix}-monthlyIncome`} type="number" min="0" step="0.01"
        value={value.monthlyIncome} onChange={set('monthlyIncome')} error={err('monthlyIncome')} />
    </div>
  )
}

export default PersonFields
