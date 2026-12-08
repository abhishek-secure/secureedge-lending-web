import { Copy, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { createUser, generateTemporaryPassword, updateUser } from '../services/userAdminService'

const STATUSES = [{ code: 'ACTIVE', label: 'Active' }, { code: 'INACTIVE', label: 'Inactive (cannot log in)' }]

/** Optional text fields go to the API as null, never "": the backend's @Pattern rejects an empty mobile. */
const orNull = (v) => (v?.trim() ? v.trim() : null)

/**
 * Create or edit a staff user. `user` null = create.
 *
 * The backend overwrites every field on update (a missing mobile becomes null), so edit always sends back
 * the values it was given. Editing yourself locks status and roles so an admin cannot lock themselves out.
 */
function UserFormModal({ user, isSelf, roles, branches, onClose, onSaved }) {
  const isEdit = Boolean(user)
  // Older backends do not return mobile in UserView; saving would then erase the stored number.
  const mobileUnknown = isEdit && !('mobile' in user)
  const [form, setForm] = useState(() => ({
    username: user?.username ?? '',
    fullName: user?.fullName ?? '',
    mobile: user?.mobile ?? '',
    email: user?.email ?? '',
    branchId: user?.branchId ? String(user.branchId) : '',
    roles: user?.roles ?? [],
    status: user?.status ?? 'ACTIVE',
    unlock: false,
    temporaryPassword: isEdit ? '' : generateTemporaryPassword(),
  }))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const toggleRole = (code) => setForm((f) => ({
    ...f, roles: f.roles.includes(code) ? f.roles.filter((r) => r !== code) : [...f.roles, code],
  }))

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(form.temporaryPassword)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked (e.g. plain http on another host): the password is visible to copy by hand.
    }
  }

  const save = async () => {
    setBusy(true); setError(null)
    const common = {
      fullName: form.fullName.trim(),
      mobile: orNull(form.mobile),
      email: orNull(form.email),
      branchId: form.branchId ? Number(form.branchId) : null,
      roles: form.roles,
    }
    try {
      const saved = isEdit
        ? await updateUser(user.id, { ...common, status: form.status, unlock: form.unlock })
        : await createUser({ ...common, username: form.username.trim().toLowerCase(), temporaryPassword: form.temporaryPassword })
      onSaved(saved, isEdit ? `User ${saved.username} updated.` : `User ${saved.username} created. Share the temporary password securely; they must change it at first login.`)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const fieldErrors = error?.fieldErrors?.() ?? {}
  return (
    <Modal open title={isEdit ? `Edit user · ${user.username}` : 'New user'} onClose={onClose} busy={busy} width="max-w-2xl"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={save}>{isEdit ? 'Save changes' : 'Create user'}</Button>
      </>}>
      <div className="space-y-4">
        {mobileUnknown && (
          <Alert tone="info">The server did not send this user&apos;s current mobile number. Saving will replace it with
            what you enter below (or clear it if left empty).</Alert>
        )}
        {isSelf && <Alert tone="info">You are editing your own account: status and roles cannot be changed here.</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          {isEdit ? (
            <FormField label="Username" name="username" value={user.username} disabled readOnly hint="Username cannot be changed" />
          ) : (
            <FormField label="Username" name="username" required value={form.username} autoComplete="off"
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value.toLowerCase() }))}
              error={fieldErrors.username} hint="3–50 characters: letters, digits, . _ -" />
          )}
          <FormField label="Full name" name="fullName" required value={form.fullName} onChange={set('fullName')}
            error={fieldErrors.fullName} />
          <FormField label="Mobile" name="mobile" value={form.mobile} inputMode="numeric" maxLength={10}
            onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, '') }))}
            error={fieldErrors.mobile} hint="10 digits, starts with 6–9" />
          <FormField label="Email" name="email" type="email" value={form.email} onChange={set('email')} error={fieldErrors.email} />
          <FormField label="Branch" name="branchId" as="select" required value={form.branchId} onChange={set('branchId')}
            error={fieldErrors.branchId} options={branches.map((b) => ({ code: String(b.id), label: `${b.code} · ${b.label}` }))} />
          {isEdit && (
            <FormField label="Status" name="status" as="select" required value={form.status} onChange={set('status')}
              disabled={isSelf} error={fieldErrors.status} options={STATUSES} placeholder="Select status" />
          )}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-semibold text-brand-ink">Roles <span className="text-brand-red">*</span></legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {roles.map((r) => (
              <label key={r.code} className={`flex gap-2.5 rounded-lg border px-3 py-2.5 ${form.roles.includes(r.code)
                ? 'border-brand-blue bg-brand-blueSoft' : 'border-brand-border'} ${isSelf ? 'opacity-60' : 'cursor-pointer'}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={form.roles.includes(r.code)}
                  disabled={isSelf} onChange={() => toggleRole(r.code)} />
                <span>
                  <span className="block text-[13px] font-semibold">{r.name}</span>
                  <span className="block text-[11.5px] text-brand-dim" title={r.permissions.join('\n')}>
                    {r.permissions.length} permission{r.permissions.length === 1 ? '' : 's'}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {fieldErrors.roles && <p className="mt-1 text-[11.5px] font-medium text-brand-redDark">{fieldErrors.roles}</p>}
        </fieldset>

        {!isEdit && (
          <FormField label="Temporary password" name="temporaryPassword" required error={fieldErrors.temporaryPassword}
            hint="Shown only now. The user must change it at first login.">
            <div className="flex gap-2">
              <input id="f-temporaryPassword" className={`se-input font-mono ${fieldErrors.temporaryPassword ? 'se-input-error' : ''}`}
                value={form.temporaryPassword} onChange={set('temporaryPassword')} autoComplete="new-password" />
              <Button variant="secondary" icon={RefreshCw} aria-label="Generate new password"
                onClick={() => setForm((f) => ({ ...f, temporaryPassword: generateTemporaryPassword() }))} />
              <Button variant="secondary" icon={Copy} onClick={copyPassword}>{copied ? 'Copied' : 'Copy'}</Button>
            </div>
          </FormField>
        )}

        {isEdit && user.locked && (
          <label className="flex items-center gap-2 text-[13px] font-medium">
            <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.unlock}
              onChange={(e) => setForm((f) => ({ ...f, unlock: e.target.checked }))} />
            Unlock account (locked after too many failed logins)
          </label>
        )}

        <Alert error={error && !error.errors.length ? error : null} />
      </div>
    </Modal>
  )
}

export default UserFormModal
