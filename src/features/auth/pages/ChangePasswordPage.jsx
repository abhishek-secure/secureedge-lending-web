import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import { useAuth } from '../../../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import { changePassword } from '../services/authService'

/** Shown after first login / password expiry, and from the user menu. */
function ChangePasswordPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const mismatch = form.confirm && form.next !== form.confirm

  const submit = async (e) => {
    e.preventDefault()
    if (mismatch) return
    setBusy(true)
    setError(null)
    try {
      await changePassword(form.current, form.next)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return (
    <AuthLayout>
      <h2 className="text-[24px] font-bold">Change password</h2>
      <p className="mb-6 mt-1 text-[13.5px] text-brand-dim">
        {user?.mustChangePassword ? 'You must set a new password before continuing.' : 'Choose a new password.'}
        {' '}At least 8 characters with upper and lower case, a digit and a special character. Your last 5 passwords cannot be reused.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <FormField label="Current password" name="current" type="password" autoComplete="current-password" required value={form.current} onChange={set('current')} />
        <FormField label="New password" name="next" type="password" autoComplete="new-password" required value={form.next} onChange={set('next')} />
        <FormField label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')}
          error={mismatch ? 'Passwords do not match' : null} />
        <Alert error={error} />
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!form.current || !form.next || mismatch}>Update password</Button>
      </form>
    </AuthLayout>
  )
}

export default ChangePasswordPage
