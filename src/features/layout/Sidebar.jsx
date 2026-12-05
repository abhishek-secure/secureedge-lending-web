import { X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import BrandMark from '../../components/BrandMark'
import { useAuth } from '../../context/AuthContext'
import { NAVIGATION } from './navigation'

/** Menu items filtered by permission. Shared by the desktop sidebar and the mobile drawer. */
function NavItems({ onNavigate }) {
  const { can } = useAuth()
  return (
    <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
      {NAVIGATION.map(({ section, items }) => {
        const visible = items.filter((i) => !i.anyOf || can(...i.anyOf))
        if (!visible.length) return null
        return (
          <div key={section} className="mt-4">
            <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-brand-dim">{section}</p>
            {visible.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end ?? to === '/los/applications'} onClick={onNavigate}
                className={({ isActive }) => `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors ${
                  isActive ? 'bg-brand-redSoft text-brand-red' : 'text-brand-slate hover:bg-brand-bg hover:text-brand-ink'}`}>
                {({ isActive }) => (<>
                  <Icon size={17} strokeWidth={2} />{label}
                  {isActive && <span className="absolute right-1.5 h-4 w-[3px] rounded-full bg-brand-red" />}
                </>)}
              </NavLink>
            ))}
          </div>
        )
      })}
    </nav>
  )
}

/**
 * Desktop: fixed sidebar (md and up). Mobile: slide-in drawer opened from the header menu button,
 * used by BC agents and field staff on phones and tablets.
 */
function Sidebar({ mobileOpen, onClose }) {
  return (
    <>
      <aside className="hidden h-screen w-[230px] shrink-0 flex-col border-r border-brand-border bg-brand-panel md:flex">
        <div className="px-6 pb-4 pt-5"><BrandMark /></div>
        <NavItems />
        <p className="px-6 pb-4 text-[10.5px] text-brand-dim">SecureEdge Lending v0.19</p>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <aside className="absolute inset-y-0 left-0 flex w-[260px] flex-col bg-brand-panel shadow-modal">
            <div className="flex items-center justify-between px-5 pb-3 pt-4">
              <BrandMark className="w-[120px]" />
              <button type="button" aria-label="Close menu" onClick={onClose}
                className="grid h-9 w-9 place-items-center rounded-full text-brand-dim hover:bg-brand-bg"><X size={20} /></button>
            </div>
            <NavItems onNavigate={onClose} />
          </aside>
        </div>
      )}
    </>
  )
}

export default Sidebar
