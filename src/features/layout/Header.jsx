import { ChevronDown, KeyRound, LogOut, Menu } from 'lucide-react'
import BrandMark from '../../components/BrandMark'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { humanize } from '../../services/format'
import { logout } from '../auth/services/authService'

function Header({ onMenu }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const initials = (user?.fullName ?? user?.username ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  const signOut = async () => {
    await logout().catch(() => {})
    navigate('/login', { replace: true })
  }

  return (
    <header className="flex items-center justify-between gap-4 border-b border-brand-border bg-brand-panel px-4 py-3 sm:px-7 md:justify-end">
      <div className="flex items-center gap-2 md:hidden">
        <button type="button" aria-label="Open menu" onClick={onMenu}
          className="grid h-10 w-10 place-items-center rounded-lg text-brand-ink hover:bg-brand-bg"><Menu size={22} /></button>
        <BrandMark className="w-[110px]" />
      </div>
      <div className="relative">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu"
          aria-label={`User menu for ${user?.fullName ?? 'current user'}`}
          className="flex items-center gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-brand-bg">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-redSoft text-[13px] font-bold text-brand-red">{initials}</span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="flex items-center gap-1 text-[13.5px] font-bold">{user?.fullName}<ChevronDown size={14} /></span>
            <span className="text-[11.5px] text-brand-dim">{user?.roles?.map(humanize).join(', ')}</span>
          </span>
        </button>
        {open && (
          <div className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-lg border border-brand-border bg-white py-1 shadow-modal"
            onMouseLeave={() => setOpen(false)}>
            <button type="button" onClick={() => navigate('/change-password')}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] hover:bg-brand-bg"><KeyRound size={15} /> Change password</button>
            <button type="button" onClick={signOut}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-brand-redDark hover:bg-brand-redSoft"><LogOut size={15} /> Sign out</button>
          </div>
        )}
      </div>
    </header>
  )
}

export default Header
