import { CopyPlus, PackagePlus, Pencil, Search } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate, formatInr } from '../../../../services/format'
import { invalidateProducts } from '../../../los/applications/services/referenceDataService'
import ProductFormModal from '../components/ProductFormModal'
import { CATEGORIES, effectiveVersions, listProducts, todayIso } from '../services/productAdminService'

const BADGE = {
  current: ['In effect', 'bg-brand-greenSoft text-brand-green'],
  scheduled: ['Scheduled', 'bg-brand-blueSoft text-brand-blue'],
  superseded: ['Superseded', 'bg-brand-bg text-brand-slate'],
  expired: ['Expired', 'bg-brand-bg text-brand-slate'],
  inactive: ['Inactive', 'bg-brand-bg text-brand-slate'],
}

/** Where a version stands today. Only one version per code is "In effect" (same rule as the backend). */
function versionState(p, currentIds, today) {
  if (currentIds.has(p.id)) return 'current'
  if (!p.active) return 'inactive'
  if (p.effectiveFrom > today) return 'scheduled'
  if (p.effectiveTo != null && p.effectiveTo < today) return 'expired'
  return 'superseded'
}

const categoryLabel = (code) => CATEGORIES.find((c) => c.code === code)?.label ?? code
const pct = (f) => (f == null ? '—' : `${Number((Number(f) * 100).toFixed(2))}%`)

/** Loan products and their versions: limits, pricing, validity. Drives the application form. */
function ProductListPage() {
  const { can } = useAuth()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState(null) // null | { mode: 'new' | 'edit' | 'version', product }
  const [notice, setNotice] = useState(null)
  const list = useAsync(() => listProducts(), [])
  const canCreate = can('ADMIN_PRODUCT:CREATE')
  const canUpdate = can('ADMIN_PRODUCT:UPDATE')

  const today = todayIso()
  const products = list.data ?? []
  const currentIds = new Set(effectiveVersions(products, today).map((p) => p.id))
  const q = query.trim().toLowerCase()
  const rows = products.filter((p) => (!category || p.category === category)
    && (!q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)))
  const open = (next) => { setNotice(null); setEditing(next) }

  const onSaved = (_saved, message) => {
    setEditing(null)
    setNotice(message)
    invalidateProducts()
    list.reload()
  }

  return (
    <>
      <PageHeader title="Products" subtitle="Loan products, their limits and pricing. Each change from a later date is a new version."
        actions={canCreate && (
          <Button icon={PackagePlus} disabled={!list.data} onClick={() => open({ mode: 'new', product: null })}>New product</Button>)} />

      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}

      <Card bodyClassName="p-0">
        <div className="flex flex-wrap gap-3 border-b border-brand-border p-4">
          <div className="relative w-full max-w-md">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-dim" />
            <input className="se-input pl-9" placeholder="Search by code or name" value={query}
              onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
          </div>
          <select className="se-input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </div>

        {list.error && <div className="p-4"><Alert error={list.error} /></div>}
        {list.loading ? <Loader /> : rows.length ? (
          <div className="overflow-x-auto">
            <table className="se-table w-full">
              <thead className="bg-brand-bg/60">
                <tr><th>Product</th><th>Category</th><th>Amount</th><th>Tenure</th><th>Rate</th><th>FOIR / LTV</th>
                  <th>Effective</th><th>Status</th>
                  {(canCreate || canUpdate) && <th><span className="sr-only">Actions</span></th>}</tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((p) => {
                  const state = versionState(p, currentIds, today)
                  const [label, cls] = BADGE[state]
                  return (
                    <tr key={p.id} className={state === 'current' || state === 'scheduled' ? '' : 'opacity-70'}>
                      <td>
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-[11.5px] text-brand-dim">{p.code}{p.secured && ' · Secured'}</div>
                      </td>
                      <td>{categoryLabel(p.category)}</td>
                      <td className="whitespace-nowrap">{formatInr(p.minAmount, { decimals: false })} – {formatInr(p.maxAmount, { decimals: false })}</td>
                      <td className="whitespace-nowrap">{p.minTenureMonths}–{p.maxTenureMonths} months</td>
                      <td className="whitespace-nowrap">
                        {Number(p.cardRate)}%
                        <div className="text-[11.5px] text-brand-dim">
                          {p.interestType === 'FLOATING' ? 'Floating' : 'Fixed'}{p.benchmark ? ` · ${p.benchmark} + ${Number(p.spread)}%` : ''}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">{pct(p.maxFoir)} / {pct(p.maxLtv)}</td>
                      <td className="whitespace-nowrap">
                        {formatDate(p.effectiveFrom)}
                        <div className="text-[11.5px] text-brand-dim">{p.effectiveTo ? `to ${formatDate(p.effectiveTo)}` : 'No end date'}</div>
                      </td>
                      <td><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${cls}`}>{label}</span></td>
                      {(canCreate || canUpdate) && (
                        <td className="whitespace-nowrap text-right">
                          {canUpdate && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => open({ mode: 'edit', product: p })}>Edit</Button>}
                          {canCreate && <Button size="sm" variant="ghost" icon={CopyPlus} onClick={() => open({ mode: 'version', product: p })}>New version</Button>}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : !list.error && (
          <EmptyState title={q || category ? 'No products match' : 'No products yet'}>
            {q || category ? 'Try a different search or category.' : canCreate && 'Create the first loan product.'}
          </EmptyState>
        )}
      </Card>

      {editing && (
        <ProductFormModal key={editing.product ? `${editing.mode}-${editing.product.id}` : 'new'} mode={editing.mode}
          product={editing.product} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </>
  )
}

export default ProductListPage
