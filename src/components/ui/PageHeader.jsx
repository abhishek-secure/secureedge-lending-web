/** Title row at the top of every page. */
function PageHeader({ title, subtitle, actions, back }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {back}
        <h1 className="text-[22px] font-bold text-brand-ink">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[13px] text-brand-dim">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export default PageHeader
