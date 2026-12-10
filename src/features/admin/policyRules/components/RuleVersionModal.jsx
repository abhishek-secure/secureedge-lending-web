import { useRef, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { todayIso } from '../../products/services/productAdminService'
import { LEVELS, SEVERITIES, addRuleVersion, describeConditionError } from '../services/policyRuleService'

/**
 * New rule, or a new version of an existing rule (`base` = the version to copy). Code and product
 * scope identify the rule, so they are locked for a new version.
 */
function RuleVersionModal({ base, products, reasons, variables, onClose, onSaved }) {
  const isVersion = Boolean(base)
  const exprRef = useRef(null)
  const [form, setForm] = useState(() => ({
    ruleCode: base?.ruleCode ?? '',
    productCode: base?.productCode ?? '',
    description: base?.description ?? '',
    expression: base?.expression ?? '',
    severity: base?.severity ?? 'DEVIATION',
    level: base?.level != null ? String(base.level) : '1',
    rejectReasonCode: base?.rejectReasonCode ?? '',
    effectiveFrom: todayIso(),
  }))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (name, transform = (v) => v) => (e) => setForm((f) => ({ ...f, [name]: transform(e.target.value) }))
  const deviation = form.severity === 'DEVIATION'
  const incomplete = !form.ruleCode || !form.description.trim() || !form.expression.trim() || !form.effectiveFrom
    || (deviation ? !form.level : !form.rejectReasonCode)

  /** Insert a variable name at the cursor in the condition box. */
  const insertVariable = (name) => {
    const el = exprRef.current
    const start = el?.selectionStart ?? form.expression.length
    const end = el?.selectionEnd ?? form.expression.length
    const before = form.expression.slice(0, start)
    const pad = before && !before.endsWith(' ') ? ' ' : ''
    const next = `${before}${pad}${name}${form.expression.slice(end)}`
    setForm((f) => ({ ...f, expression: next }))
    requestAnimationFrame(() => {
      if (!el) return
      el.focus()
      const pos = before.length + pad.length + name.length
      el.setSelectionRange(pos, pos)
    })
  }

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const saved = await addRuleVersion({
        productCode: form.productCode || null,
        ruleCode: form.ruleCode.trim(),
        description: form.description.trim(),
        expression: form.expression.trim(),
        severity: form.severity,
        level: deviation ? Number(form.level) : null,
        rejectReasonCode: deviation ? null : form.rejectReasonCode,
        effectiveFrom: form.effectiveFrom,
      })
      onSaved(saved, `${saved.ruleCode} version ${saved.version} saved, effective from ${saved.effectiveFrom}.`)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const fe = error?.fieldErrors?.() ?? {}
  const conditionError = describeConditionError(error)
  const productLabel = (code) => products.find((p) => p.code === code)?.name ?? code
  return (
    <Modal open title={isVersion ? `New version · ${base.ruleCode} (now v${base.version})` : 'New policy rule'}
      onClose={onClose} busy={busy} width="max-w-3xl"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={incomplete} onClick={save}>Save {isVersion ? 'new version' : 'rule'}</Button>
      </>}>
      <div className="space-y-4">
        <Alert tone="info">Rules are never edited. Saving adds a new version; from its effective date it replaces the
          earlier version for new credit assessments. Assessments already done keep the version they used.</Alert>

        <div className="grid gap-4 sm:grid-cols-2">
          {isVersion ? (<>
            <FormField label="Rule code" name="ruleCode" value={form.ruleCode} disabled readOnly />
            <FormField label="Applies to" name="productCode" disabled readOnly
              value={form.productCode ? productLabel(form.productCode) : 'All products'} />
          </>) : (<>
            <FormField label="Rule code" name="ruleCode" required value={form.ruleCode} maxLength={40} autoComplete="off"
              onChange={set('ruleCode', (v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))} error={fe.ruleCode}
              hint="3–40 characters: A–Z, 0–9, _ (e.g. MIN_BUREAU_SCORE)" />
            <FormField label="Applies to" name="productCode" as="select" value={form.productCode}
              options={products.map((p) => ({ code: p.code, label: `${p.name} (${p.code})` }))}
              placeholder="All products" onChange={set('productCode')} error={fe.productCode}
              hint="A product rule overrides the all-products rule with the same code" />
          </>)}
          <FormField label="Description" name="description" required className="sm:col-span-2" value={form.description}
            maxLength={200} onChange={set('description')} error={fe.description} hint="Shown to analysts in the credit assessment" />
        </div>

        <FormField label="Condition" name="expression" required error={fe.expression}
          hint="The rule passes when this is true. Use the variables below, numbers, true / false / null, + - * /, comparisons (== != < <= > >=), and / or / !, and brackets.">
          <textarea id="f-expression" ref={exprRef} rows={3} maxLength={500} spellCheck={false}
            className={`se-input h-auto py-2 font-mono text-[13px] ${fe.expression || conditionError ? 'se-input-error' : ''}`}
            placeholder="e.g. bureauScore == null or bureauScore >= 700" value={form.expression}
            onChange={set('expression')} />
        </FormField>
        {conditionError && (
          <div role="alert" className="-mt-2 rounded-lg bg-brand-redSoft px-4 py-3 text-[13px] text-brand-redDark">
            <p className="font-semibold">{conditionError.message}</p>
            {conditionError.near && (
              <p className="mt-1">Problem starts at: <code className="rounded bg-white px-1.5 py-0.5 text-[12px]">{conditionError.near}</code></p>
            )}
            <details className="mt-1.5 text-[11.5px] opacity-80">
              <summary className="cursor-pointer">Details</summary>
              <p className="mt-1 break-all font-mono">{error.message}</p>
              {error.traceId && <p className="mt-1">Ref: {error.traceId}</p>}
            </details>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-[11.5px] font-semibold text-brand-dim">Variables (click to insert)</p>
          <div className="flex flex-wrap gap-1.5">
            {variables.map((v) => (
              <button key={v} type="button" onClick={() => insertVariable(v)}
                className="rounded-md border border-brand-border bg-brand-bg px-2 py-0.5 font-mono text-[11.5px] text-brand-ink hover:border-brand-blue hover:text-brand-blue">
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="When the rule fails" name="severity" as="select" required options={SEVERITIES}
            value={form.severity} onChange={set('severity')} error={fe.severity} />
          {deviation ? (
            <FormField label="Deviation level" name="level" as="select" required options={LEVELS} value={form.level}
              onChange={set('level')} error={fe.level} hint="Decides who can approve the deviation" />
          ) : (
            <FormField label="Rejection reason" name="rejectReasonCode" as="select" required value={form.rejectReasonCode}
              options={reasons.map((r) => ({ code: r.code, label: r.label }))} onChange={set('rejectReasonCode')}
              error={fe.rejectReasonCode} placeholder="Select reason" />
          )}
          <FormField label="Effective from" name="effectiveFrom" type="date" required value={form.effectiveFrom}
            onChange={set('effectiveFrom')} error={fe.effectiveFrom} />
        </div>

        <Alert error={error && !error.errors.length && !conditionError ? error : null} />
      </div>
    </Modal>
  )
}

export default RuleVersionModal
