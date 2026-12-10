import { useMemo, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { formatInr } from '../../../../services/format'
import { BRANCH_TYPES } from '../../branches/services/branchAdminService'
import { ladderProblem, MAX_LEVEL, MAX_RANK, requestCreateRule, requestUpdateRule } from '../services/delegationService'

/** Form value of the default matrix (a select cannot use '' for a real option). */
const DEFAULT = '*'
const LEVELS = Array.from({ length: MAX_LEVEL + 1 }, (_, i) => ({ code: String(i), label: i === 0 ? '0 - no deviations' : `Up to L${i}` }))

/**
 * Request a new rule or a change to one. `rule` null = new. `defaultScope`: product code ('' = default matrix)
 * pre-selected for a new rule. Nothing changes until another admin approves the request.
 */
function RuleFormModal({ open, rule, defaultScope = '', rules, products, roles, onClose, onRequested }) {
  const isEdit = Boolean(rule)
  const [form, setForm] = useState(() => ({
    productCode: rule ? (rule.productCode ?? DEFAULT) : (defaultScope || DEFAULT),
    roleCode: rule?.roleCode ?? '',
    branchType: rule?.branchType ?? '',
    maxAmount: rule ? String(rule.maxAmount) : '',
    maxDeviationLevel: rule ? String(rule.maxDeviationLevel) : '0',
    rank: rule ? String(rule.rank) : '',
    reason: '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const candidate = {
    productCode: form.productCode === DEFAULT ? null : form.productCode, roleCode: form.roleCode, branchType: form.branchType,
    maxAmount: Number(form.maxAmount), maxDeviationLevel: Number(form.maxDeviationLevel), rank: Number(form.rank),
  }
  const complete = form.roleCode && form.branchType && Number(form.maxAmount) > 0 && Number(form.rank) >= 1
  const problem = complete ? ladderProblem(rules, candidate, rule?.id) : null
  const changed = !isEdit || ['roleCode', 'branchType', 'maxAmount', 'maxDeviationLevel', 'rank']
    .some((k) => String(rule[k]) !== String(form[k]))
  const reasonOk = form.reason.trim().length >= 5

  // The ladder this rule joins, to help pick a rank.
  const ladder = useMemo(() => rules.filter((r) => r.active && (r.productCode ?? DEFAULT) === form.productCode)
    .sort((a, b) => a.rank - b.rank), [rules, form.productCode])

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const body = { ...candidate, reason: form.reason.trim() }
      const change = isEdit ? await requestUpdateRule(rule.id, body) : await requestCreateRule(body)
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error?.fieldErrors?.() ?? {}
  const productOptions = [{ code: DEFAULT, label: 'Default (every product without its own matrix)' },
    ...products.map((p) => ({ code: p.code, label: `${p.code} · ${p.name}` }))]
  return (
    <Modal open={open} title={isEdit ? `Change rule (rank ${rule.rank})` : 'New delegation rule'} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !changed || !reasonOk || Boolean(problem)} onClick={save}>Send for approval</Button></>}>
      <div className="space-y-4">
        <Alert tone="info">This creates a change request. It goes live only after another admin approves it in Config approvals.</Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Matrix" name="productCode" as="select" value={form.productCode} onChange={set('productCode')}
            options={productOptions} placeholder="Select matrix" disabled={isEdit} className="sm:col-span-2"
            hint={isEdit ? 'The product of a rule cannot change: deactivate it and add a new rule' : 'A product with its own rows ignores the default matrix'} />
          <FormField label="Role" name="roleCode" as="select" required value={form.roleCode} onChange={set('roleCode')}
            options={roles} placeholder="Select role" error={fe.roleCode} />
          <FormField label="Branch level" name="branchType" as="select" required value={form.branchType} onChange={set('branchType')}
            options={BRANCH_TYPES} placeholder="Select level" error={fe.branchType} hint="The approver must sit at this level" />
          <FormField label="Max amount (₹)" name="maxAmount" type="number" min="1" step="0.01" required value={form.maxAmount}
            onChange={set('maxAmount')} error={fe.maxAmount} hint={Number(form.maxAmount) > 0 ? formatInr(form.maxAmount, { decimals: false }) : 'Largest loan this level may sanction'} />
          <FormField label="Max deviation level" name="maxDeviationLevel" as="select" required value={form.maxDeviationLevel}
            onChange={set('maxDeviationLevel')} options={LEVELS} placeholder="Select level" error={fe.maxDeviationLevel} />
          <FormField label="Rank" name="rank" type="number" min="1" max={MAX_RANK} required value={form.rank} onChange={set('rank')}
            error={fe.rank} hint="1 = lowest authority; higher ranks need equal or larger limits" />
        </div>

        {ladder.length > 0 && (
          <div className="rounded-lg bg-brand-bg px-3 py-2 text-[12px] text-brand-slate">
            <p className="mb-1 font-semibold">Current active ladder</p>
            {ladder.map((r) => (
              <p key={r.id} className={r.id === rule?.id ? 'font-semibold text-brand-blue' : ''}>
                Rank {r.rank}: {r.roleCode} @ {r.branchType} · up to {formatInr(r.maxAmount, { decimals: false })} · deviation L{r.maxDeviationLevel}
                {r.id === rule?.id && ' (this rule)'}
              </p>
            ))}
          </div>
        )}
        {problem && <Alert>{problem}</Alert>}

        <FormField label="Reason for the change" name="reason" required error={fe.reason}
          hint={`${form.reason.trim().length}/300 · at least 5 characters · shown to the approver`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={300} value={form.reason} onChange={set('reason')} />
        </FormField>
        {error && !error.errors?.length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default RuleFormModal
