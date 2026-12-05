/**
 * Labelled input with inline error. Pass `as="select"` with `options` [{code,label}] for dropdowns,
 * or `children` for a custom control.
 */
function FormField({ label, name, error, hint, required, as = 'input', options = [], placeholder,
  className = '', children, ...inputProps }) {
  const id = `f-${name}`
  const cls = `se-input ${error ? 'se-input-error' : ''}`
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-semibold text-brand-ink">
        {label} {required && <span className="text-brand-red">*</span>}
      </label>
      {children ?? (as === 'select' ? (
        <select id={id} name={name} className={cls} aria-invalid={Boolean(error)} {...inputProps}>
          <option value="">{placeholder ?? 'Select…'}</option>
          {options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
        </select>
      ) : (
        <input id={id} name={name} className={cls} placeholder={placeholder} aria-invalid={Boolean(error)} {...inputProps} />
      ))}
      {error ? <p className="mt-1 text-[11.5px] font-medium text-brand-redDark">{error}</p>
        : hint && <p className="mt-1 text-[11.5px] text-brand-dim">{hint}</p>}
    </div>
  )
}

export default FormField
