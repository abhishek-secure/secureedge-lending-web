import { Loader2 } from 'lucide-react'

const VARIANTS = {
  primary: 'bg-brand-red text-white hover:bg-brand-redDark shadow-sm shadow-red-900/20',
  secondary: 'bg-white text-brand-ink border border-brand-border hover:bg-brand-bg',
  ghost: 'text-brand-ink hover:bg-brand-bg',
  danger: 'bg-white text-brand-redDark border border-brand-red/40 hover:bg-brand-redSoft',
  blue: 'bg-brand-blue text-white hover:brightness-95',
}
const SIZES = { sm: 'h-8 px-3 text-[12.5px]', md: 'h-10 px-4 text-[13.5px]', lg: 'h-12 px-6 text-[15px]' }

/** Brand button. `loading` disables it and shows a spinner. */
function Button({ children, variant = 'primary', size = 'md', loading = false, icon: Icon, className = '',
  type = 'button', disabled, ...props }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} strokeWidth={2} />}
      {children}
    </button>
  )
}

export default Button
