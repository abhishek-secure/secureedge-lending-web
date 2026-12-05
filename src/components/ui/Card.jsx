/** White panel used for every content block. */
function Card({ title, actions, children, className = '', bodyClassName = 'p-5' }) {
  return (
    <section className={`rounded-card border border-brand-border bg-brand-panel shadow-card ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-brand-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-brand-ink">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export default Card
