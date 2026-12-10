import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import IfscField from '../../../los/kyc/components/IfscField'
import { ALLOWED_PARENT_TYPES, BRANCH_TYPES, createBranch, typeLabel, updateBranch } from '../services/branchAdminService'

const STATUSES = [{ code: 'true', label: 'Active' }, { code: 'false', label: 'Inactive (hidden from branch lists)' }]

/**
 * Create or edit a branch. `branch` null = create.
 *
 * The backend overwrites every field on update, and `active` is a primitive boolean there: if it is not
 * sent the branch is deactivated. So edit always sends `active`; when the server did not return the
 * current value (older backend), the admin must choose it explicitly instead of a silent default.
 */
function BranchFormModal({ branch, branches, onClose, onSaved }) {
  const isEdit = Boolean(branch)
  const activeUnknown = isEdit && !('active' in branch)
  const parentOf = (b) => branches.find((p) => p.id === b?.parentId)
  const [form, setForm] = useState(() => ({
    code: branch?.code ?? '',
    name: branch?.name ?? '',
    type: branch?.type ?? 'BRANCH',
    parentCode: parentOf(branch)?.code ?? '',
    ifsc: branch?.ifsc ?? '',
    active: isEdit ? (activeUnknown ? '' : String(branch.active)) : 'true',
  }))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (name, transform = (v) => v) => (e) => setForm((f) => ({ ...f, [name]: transform(e.target.value) }))
  const allowedParents = ALLOWED_PARENT_TYPES[form.type] ?? []
  const parentOptions = branches
    .filter((b) => allowedParents.includes(b.type) && b.id !== branch?.id)
    .map((b) => ({ code: b.code, label: `${b.code} · ${b.name} (${typeLabel(b.type)})` }))

  const save = async () => {
    setBusy(true); setError(null)
    const body = {
      code: form.code.trim(),
      name: form.name.trim(),
      ifsc: form.ifsc.trim() ? form.ifsc.trim() : null,
      type: form.type,
      parentCode: allowedParents.length ? form.parentCode || null : null,
      active: form.active === 'true',
    }
    try {
      const saved = isEdit ? await updateBranch(branch.id, body) : await createBranch(body)
      onSaved(saved, isEdit ? `Branch ${saved.code} updated.` : `Branch ${saved.code} created.`)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const fieldErrors = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title={isEdit ? `Edit branch · ${branch.code}` : 'New branch'} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={activeUnknown && form.active === ''} onClick={save}>{isEdit ? 'Save changes' : 'Create branch'}</Button>
      </>}>
      <div className="space-y-4">
        {activeUnknown && (
          <Alert tone="info">The server did not send whether this branch is active. Choose the status below before saving:
            saving always sets it.</Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {isEdit ? (
            <FormField label="Code" name="code" value={branch.code} disabled readOnly hint="Code cannot be changed" />
          ) : (
            <FormField label="Code" name="code" required value={form.code} autoComplete="off" maxLength={20}
              onChange={set('code', (v) => v.toUpperCase())} error={fieldErrors.code} hint="2–20 characters: A–Z, 0–9, -" />
          )}
          <FormField label="Name" name="name" required value={form.name} maxLength={150} onChange={set('name')} error={fieldErrors.name} />

          {isEdit ? (
            <FormField label="Type" name="type" value={typeLabel(branch.type)} disabled readOnly hint="Type cannot be changed" />
          ) : (
            <FormField label="Type" name="type" as="select" required options={BRANCH_TYPES} value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value, parentCode: '' }))} error={fieldErrors.type} placeholder="Select type" />
          )}
          {allowedParents.length > 0 ? (
            <FormField label="Parent" name="parentCode" as="select" required options={parentOptions} value={form.parentCode}
              onChange={set('parentCode')} error={fieldErrors.parentCode}
              hint={form.type === 'RO' ? 'A regional office sits under the head office' : 'A branch sits under a regional office or the head office'} />
          ) : (
            <FormField label="Parent" name="parentCode" value="None (top of the hierarchy)" disabled readOnly />
          )}

          <IfscField value={form.ifsc} onChange={(ifsc) => setForm((f) => ({ ...f, ifsc }))} error={fieldErrors.ifsc}
            hint="Optional. Must be in the IFSC master, e.g. SEDG0000101" />
          {isEdit && (
            <FormField label="Status" name="active" as="select" required options={STATUSES} value={form.active}
              onChange={set('active')} error={fieldErrors.active} placeholder="Select status"
              hint="Inactive branches no longer appear in branch dropdowns" />
          )}
        </div>

        <Alert error={error && !error.errors.length ? error : null} />
      </div>
    </Modal>
  )
}

export default BranchFormModal
