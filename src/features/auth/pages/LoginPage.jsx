import { Eye, EyeOff, Lock, User } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import { useAuth } from '../../../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import { login } from '../services/authService'

function LoginPage() {
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [form, setForm] = useState({ username: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (isAuthenticated) return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const session = await login(form.username.trim(), form.password)
      const next = session.user.mustChangePassword ? '/change-password' : location.state?.from ?? '/'
      navigate(next, { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <h2 className="text-[26px] font-bold">Sign in</h2>
      <p className="mb-6 mt-1 text-[14px] text-brand-dim">Use your bank staff credentials.</p>
      {params.get('expired') && !error && <div className="mb-4"><Alert tone="info">Your session expired. Please sign in again.</Alert></div>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Username</span>
          <span className="flex h-12 items-center rounded-xl border border-[#d8d8d8] bg-white px-4 focus-within:ring-4 focus-within:ring-red-100">
            <User size={18} className="mr-3 text-brand-dim" />
            <input autoComplete="username" autoFocus required value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="h-full flex-1 bg-transparent text-[14px] outline-none" placeholder="e.g. maker" />
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Password</span>
          <span className="flex h-12 items-center rounded-xl border border-[#d8d8d8] bg-white px-4 focus-within:ring-4 focus-within:ring-red-100">
            <Lock size={18} className="mr-3 text-brand-dim" />
            <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="h-full flex-1 bg-transparent text-[14px] outline-none" placeholder="••••••••" />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="Toggle password visibility"
              className="text-brand-dim hover:text-brand-red">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
          </span>
        </label>
        <Alert error={error} />
        <Button type="submit" size="lg" loading={busy} className="w-full" disabled={!form.username || !form.password}>
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-[12px] text-brand-dim">
        Forgot your password? Contact your branch administrator to reset it.
      </p>
    </AuthLayout>
  )
}

export default LoginPage
