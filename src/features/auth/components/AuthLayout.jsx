import leftShape from '../../../assets/left-shape.png'
import rightShape from '../../../assets/right-shape.png'
import BrandMark from '../../../components/BrandMark'

/** Split login layout matching the FRMS sign-in screens: dark brand panel + form panel. */
function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen bg-[#F3F3F3] lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-brand-dark text-white lg:flex lg:items-center lg:justify-center">
        <img src={leftShape} alt="" aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-0 w-[280px] opacity-30" />
        <div className="relative w-[420px]">
          <h1 className="text-[28px] font-bold leading-8 tracking-tight">Welcome to SecureEdge Lending</h1>
          <div className="mt-4 h-[3px] w-[150px] bg-brand-red" />
          <h2 className="mt-5 text-[22px] font-semibold leading-8">From application to NOC, on one platform</h2>
          <p className="mt-2 text-[14px] leading-5 text-white/80">
            Capture applications, verify customers, assess credit and sanction loans with full audit trail,
            then service them through disbursal, collections and closure.
          </p>
          <ul className="mt-8 space-y-2 text-[13px] text-white/85">
            <li>• Branch, BC and online channels</li>
            <li>• RBI-aligned KFS, IRACP and fair-practice controls</li>
            <li>• Maker-checker and delegation of powers</li>
          </ul>
        </div>
      </aside>
      <main className="relative flex items-center justify-center px-5 py-10">
        <img src={rightShape} alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 w-[220px] opacity-40" />
        <div className="relative w-full max-w-[440px]">
          <BrandMark className="mb-8 w-[220px]" />
          {children}
        </div>
      </main>
    </div>
  )
}

export default AuthLayout
