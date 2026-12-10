import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { TEXT_MAX, TEXT_MIN } from '../../configChanges/services/configChangeService'
import { APPLICANT_ROLES, MAX_SORT, requestUpsertItem } from '../services/checklistService'

/**
 * Request a product row: a new document, an override of a default, or a change / reactivation of the
 * product's own row. `line` null = new document. `taken`: Set of "ROLE|DOC" already on the checklist.
 */
function ChecklistItemModal({ product, line, role, docTypes, taken, onClose, onRequested }) {
  const isNew = !line
  const [form, setForm] = useState({
    applicantRole: line?.applicantRole ?? role ?? 'PRIMARY',
    docType: line?.docType ?? '',
    mandatory: line ? line.mandatory : true,
    sortOrder: line ? String(line.sortOrder) : '',
    reason: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const sort = Number(form.sortOrder)
  const sortOk = form.sortOrder !== '' && Number.isInteger(sort) && sort >= 0 && sort <= MAX_SORT
  const duplicate = isNew && form.docType && taken.has(`${form.applicantRole}|${form.docType}`)
  const changed = isNew || !line.own || !line.own.active || line.mandatory !== form.mandatory || String(line.sortOrder) !== form.sortOrder
  const reasonOk = form.reason.trim().length >= TEXT_MIN
  const docLabel = (code) => docTypes.find((d) => d.code === code)?.label ?? code

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const change = await requestUpsertItem(product.id, form.applicantRole, form.docType,
        { mandatory: form.mandatory, sortOrder: sort, reason: form.reason.trim() })
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const title = isNew ? `Add a document to ${product.code}`
    : line.source === 'DEFAULT' ? `Override ${docLabel(line.docType)} for ${product.code}`
      : line.own && !line.own.active ? `Reactivate ${docLabel(line.docType)}` : `Change ${docLabel(line.docType)}`
  const fe = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title={title} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!form.docType || !sortOk || !reasonOk || duplicate || !changed} onClick={save}>Send for approval</Button></>}>
      <div className="space-y-4">
        <Alert tone="info">
          {line?.source === 'DEFAULT'
            ? `This document comes from the all-product default. Your change applies to ${product.code} only.`
            : 'This creates a change request. It goes live only after another admin approves it in Config approvals.'}
        </Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Applicant" name="applicantRole" as="select" required options={APPLICANT_ROLES} placeholder="Select"
            value={form.applicantRole} onChange={set('applicantRole')} disabled={!isNew} />
          <FormField label="Document" name="docType" as="select" required options={docTypes} placeholder="Select document"
            value={form.docType} onChange={set('docType')} disabled={!isNew} error={fe.docType} />
          <FormField label="Display order" name="sortOrder" type="number" min="0" max={MAX_SORT} required value={form.sortOrder}
            onChange={set('sortOrder')} error={fe.sortOrder} hint={`0 to ${MAX_SORT}; lower shows first`} />
          <label className="flex items-end gap-2 pb-2 text-[13px] font-medium">
            <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.mandatory} onChange={set('mandatory')} />
            Mandatory document
          </label>
        </div>
        {duplicate && <Alert>This document is already on the checklist for this applicant: edit that row instead.</Alert>}
        <FormField label="Reason for the change" name="reason" required error={fe.reason}
          hint={`${form.reason.trim().length}/${TEXT_MAX} · at least ${TEXT_MIN} characters · shown to the approver`}>
          <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={TEXT_MAX} value={form.reason} onChange={set('reason')} />
        </FormField>
        {error && !error.errors?.length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default ChecklistItemModal
