import { useEffect, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { TEXT_MAX, TEXT_MIN } from '../../configChanges/services/configChangeService'
import { CODE_PATTERN, DOCUMENT_TYPES, documentLabel, getChargeType, LEVY_POINTS, levyLabel, requestUpsertChargeType,
  SYSTEM_CODES } from '../services/chargeTypeService'

const EMPTY = { code: '', name: '', description: '', levyPoint: '', documentType: '', freePerYear: '', manualAllowed: false, gstDefault: true, reason: '' }

/**
 * Request a new charge type, or a change / reactivation of one (`code` set). Follows the backend rules:
 * system charges change only name, description and GST; a document charge needs a document and free copies.
 */
function ChargeTypeFormModal({ code, all, onClose, onRequested }) {
  const isEdit = Boolean(code)
  const system = isEdit && SYSTEM_CODES.has(code)
  const [form, setForm] = useState(isEdit ? null : EMPTY)
  const [loadError, setLoadError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  // Load the row fresh when editing, so the request starts from the current values.
  useEffect(() => {
    if (!isEdit) return
    getChargeType(code)
      .then((t) => setForm({ code: t.code, name: t.name ?? '', description: t.description ?? '', levyPoint: t.levyPoint,
        documentType: t.documentType ?? '', freePerYear: t.freePerYear == null ? '' : String(t.freePerYear),
        manualAllowed: t.manualAllowed, gstDefault: t.gstDefault, reason: '', active: t.active }))
      .catch(setLoadError)
  }, [code, isEdit])

  const set = (k, fix = (v) => v) => (e) => setForm((f) => ({ ...f, [k]: fix(e.target.type === 'checkbox' ? e.target.checked : e.target.value) }))

  const isDocument = form?.levyPoint === 'DOCUMENT_ISSUE'
  const takenBy = isDocument && form.documentType
    ? all.find((t) => t.active && t.documentType === form.documentType && t.code !== form.code) : null
  const problems = !form ? [] : [
    !isEdit && form.code && !CODE_PATTERN.test(form.code) && 'Code: 3 to 30 characters, capital letters, digits and underscore, starting with a letter',
    !isEdit && all.some((t) => t.code === form.code) && 'This code already exists: edit it from the list instead',
    takenBy && `${documentLabel(form.documentType)} already has an active charge (${takenBy.code})`,
  ].filter(Boolean)
  const complete = form && form.code && form.name.trim() && form.levyPoint
    && (!isDocument || (form.documentType && form.freePerYear !== '' && Number(form.freePerYear) >= 0 && Number(form.freePerYear) <= 99))
  const reasonOk = (form?.reason.trim().length ?? 0) >= TEXT_MIN

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const change = await requestUpsertChargeType(form.code, {
        name: form.name.trim(),
        description: form.description.trim() || null,
        levyPoint: form.levyPoint,
        documentType: isDocument ? form.documentType : null,
        freePerYear: isDocument ? Number(form.freePerYear) : null,
        manualAllowed: system ? false : form.manualAllowed,
        gstDefault: form.gstDefault,
        reason: form.reason.trim(),
      })
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error?.fieldErrors?.() ?? {}
  const title = !isEdit ? 'New charge type' : form && !form.active ? `Reactivate ${code}` : `Change ${code}`
  return (
    <Modal open title={title} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !reasonOk || problems.length > 0} onClick={save}>Send for approval</Button></>}>
      {loadError ? <Alert error={loadError} /> : !form ? <Loader /> : (
        <div className="space-y-4">
          <Alert tone="info">
            {system ? 'System charge: the system levies it automatically, so only the name, description and GST default can change.'
              : 'This creates a change request. It goes live only after another admin approves it in Config approvals.'}
          </Alert>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Code" name="code" required value={form.code} disabled={isEdit} maxLength={30} placeholder="e.g. LEGAL_NOTICE_CHARGE"
              onChange={set('code', (v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} error={fe.code} hint="Cannot change later" />
            <FormField label="Name" name="name" required maxLength={100} value={form.name} onChange={set('name')} error={fe.name} />
            <FormField label="Description" name="description" maxLength={300} value={form.description} onChange={set('description')}
              error={fe.description} className="sm:col-span-2" />
            {system ? (
              <FormField label="Levied" name="levyPoint" value={levyLabel(form.levyPoint)} disabled readOnly />
            ) : (
              <FormField label="Levied" name="levyPoint" as="select" required options={LEVY_POINTS} placeholder="Select when" value={form.levyPoint}
                onChange={(e) => setForm((f) => ({ ...f, levyPoint: e.target.value, documentType: '', freePerYear: '' }))} error={fe.levyPoint} />
            )}
            {isDocument && (
              <>
                <FormField label="Document" name="documentType" as="select" required options={DOCUMENT_TYPES} placeholder="Select document"
                  value={form.documentType} onChange={set('documentType')} error={fe.documentType} />
                <FormField label="Free copies per year" name="freePerYear" type="number" min="0" max="99" required value={form.freePerYear}
                  onChange={set('freePerYear')} error={fe.freePerYear} hint="Charged only beyond these, per financial year" />
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-6 text-[13px] font-medium">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.gstDefault} onChange={set('gstDefault')} />
              GST applies by default
            </label>
            {!system && (
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.manualAllowed} onChange={set('manualAllowed')} />
                Staff may raise it manually on a loan
              </label>
            )}
          </div>
          {problems.map((p) => <Alert key={p}>{p}</Alert>)}
          <FormField label="Reason for the change" name="reason" required error={fe.reason}
            hint={`${form.reason.trim().length}/${TEXT_MAX} · at least ${TEXT_MIN} characters · shown to the approver`}>
            <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={TEXT_MAX} value={form.reason} onChange={set('reason')} />
          </FormField>
          {error && !error.errors?.length && <Alert error={error} />}
        </div>
      )}
    </Modal>
  )
}

export default ChargeTypeFormModal
