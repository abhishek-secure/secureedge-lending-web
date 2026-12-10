import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatInr } from '../../../../services/format'
import { getProducts } from '../../../los/applications/services/referenceDataService'
import ReasonRequestModal from '../../configChanges/components/ReasonRequestModal'
import { listConfigChanges } from '../../configChanges/services/configChangeService'
import ChargeTypeFormModal from '../components/ChargeTypeFormModal'
import ProductChargeFormModal from '../components/ProductChargeFormModal'
import { CONFIG_TYPE, documentLabel, getScheduleOfCharges, levyLabel, listChargeTypes, listProductCharges, PRODUCT_CHARGE_TYPE,
  requestDeactivateChargeType, requestDeactivateProductCharge, SYSTEM_CODES } from '../services/chargeTypeService'

const TABS = [{ code: 'master', label: 'Charge master' }, { code: 'product', label: 'Product charges' }, { code: 'schedule', label: 'Schedule of charges' }]
const ACTION_TEXT = { CREATE: 'new', UPDATE: 'change', DELETE: 'deactivation' }
const yesNo = (v) => (v ? 'Yes' : 'No')

/** Charge master (maker-checker) and a product's schedule of charges. */
function ChargeTypesPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.code === params.get('tab')) ? params.get('tab') : 'master'
  return (
    <>
      <PageHeader title="Charge types" subtitle="Every charge the bank levies, when it is levied and GST. Changes need another admin's approval." />
      <div className="mb-4 flex rounded-lg border border-brand-border bg-white p-1 w-fit" role="tablist">
        {TABS.map((t) => (
          <button key={t.code} type="button" role="tab" aria-selected={tab === t.code}
            className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${tab === t.code ? 'bg-brand-red text-white' : 'text-brand-slate hover:bg-brand-bg'}`}
            onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', t.code); return n }, { replace: true })}>{t.label}</button>
        ))}
      </div>
      {tab === 'master' && <ChargeMaster canEdit={can('ADMIN_PRODUCT:UPDATE')} canSeeChanges={can('ADMIN_CONFIG:VIEW')} />}
      {tab === 'product' && <ProductCharges params={params} setParams={setParams} canEdit={can('ADMIN_PRODUCT:UPDATE')} canSeeChanges={can('ADMIN_CONFIG:VIEW')} />}
      {tab === 'schedule' && <Schedule params={params} setParams={setParams} />}
    </>
  )
}

function ChargeMaster({ canEdit, canSeeChanges }) {
  const data = useAsync(() => Promise.all([
    listChargeTypes(),
    canSeeChanges ? listConfigChanges({ status: 'PENDING', type: CONFIG_TYPE }) : Promise.resolve([]),
  ]), [])
  const [showInactive, setShowInactive] = useState(false)
  const [editing, setEditing] = useState(null) // { code } ; code null = new
  const [deactivating, setDeactivating] = useState(null)
  const [notice, setNotice] = useState(null)

  if (data.loading && !data.data) return <Loader />
  const [types, pendingChanges] = data.data ?? [[], []]
  const pending = Object.fromEntries(pendingChanges.map((c) => [c.configKey, c]))
  const newPending = pendingChanges.filter((c) => c.action === 'CREATE')
  const rows = types.filter((t) => showInactive || t.active)

  const requested = (change) => {
    setEditing(null); setDeactivating(null)
    setNotice(`Change request #${change.id} sent. It goes live after another admin approves it in Config approvals.`)
    data.reload()
  }

  return (
    <>
      <div className="mb-4 space-y-3">
        {data.error && <Alert error={data.error} />}
        {notice && <Alert tone="success">{notice}</Alert>}
        {pendingChanges.length > 0 && (
          <Alert tone="info">
            {pendingChanges.length} charge-type request{pendingChanges.length > 1 ? 's are' : ' is'} waiting for approval
            {newPending.length > 0 && ` (new: ${newPending.map((c) => c.configKey).join(', ')})`}.{' '}
            <Link to="/admin/config-changes?status=PENDING&type=CHARGE_TYPE" className="font-semibold underline">Open Config approvals</Link>
          </Alert>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-[13px] font-medium">
            <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            Show inactive charge types
          </label>
          {canEdit && <Button icon={Plus} onClick={() => setEditing({ code: null })}>New charge type</Button>}
        </div>
      </div>

      <Card bodyClassName="p-0">
        {!rows.length ? <EmptyState title="No charge types" /> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="charge-type-table">
              <thead className="bg-brand-bg/60">
                <tr><th>Charge</th><th>Levied</th><th>Document · free/yr</th><th>Manual</th><th>GST</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((t) => {
                  const p = pending[t.code]
                  const system = SYSTEM_CODES.has(t.code)
                  return (
                    <tr key={t.code} className={t.active ? '' : 'text-brand-dim'}>
                      <td className="!whitespace-normal">
                        <p className="font-semibold">{t.name}{system && <span className="ml-2 rounded bg-brand-blueSoft px-1.5 py-0.5 text-[10.5px] font-semibold text-brand-blue">System</span>}</p>
                        <p className="font-mono text-[11.5px] text-brand-dim">{t.code}</p>
                        {t.description && <p className="max-w-[360px] text-[11.5px] text-brand-slate">{t.description}</p>}
                      </td>
                      <td>{levyLabel(t.levyPoint)}</td>
                      <td>{t.documentType ? <>{documentLabel(t.documentType)} · {t.freePerYear} free</> : <span className="text-brand-dim">—</span>}</td>
                      <td>{yesNo(t.manualAllowed)}</td>
                      <td>{yesNo(t.gstDefault)}</td>
                      <td>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${t.active ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-bg text-brand-slate'}`}>
                          {t.active ? 'Active' : 'Inactive'}</span>
                        {p && <span className="ml-2 rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B7791F]">Pending {ACTION_TEXT[p.action]}</span>}
                      </td>
                      <td>
                        {canEdit && !p && (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="secondary" onClick={() => setEditing({ code: t.code })}>{t.active ? 'Edit' : 'Reactivate'}</Button>
                            {t.active && !system && <Button size="sm" variant="ghost" onClick={() => setDeactivating(t)}>Deactivate</Button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && <ChargeTypeFormModal code={editing.code} all={types} onClose={() => setEditing(null)} onRequested={requested} />}
      <ReasonRequestModal open={Boolean(deactivating)} title={`Deactivate ${deactivating?.code ?? ''}`}
        send={(reason) => requestDeactivateChargeType(deactivating.code, reason)} onClose={() => setDeactivating(null)} onRequested={requested}>
        Once approved, <b>{deactivating?.name}</b> can no longer be levied. Products that use it should drop it from their charges first.
      </ReasonRequestModal>
    </>
  )
}

/** "2% (min ₹1,000, max ₹25,000)" or "₹500.00". */
function amountText(calcType, value, minAmount, maxAmount) {
  if (calcType === 'PERCENT') {
    const limits = [minAmount != null && `min ${formatInr(minAmount, { decimals: false })}`, maxAmount != null && `max ${formatInr(maxAmount, { decimals: false })}`]
      .filter(Boolean).join(', ')
    return <>{Number(value)}%{limits && <span className="text-brand-dim"> ({limits})</span>}</>
  }
  return formatInr(value)
}
const calcText = (c) => amountText(c.calc_type, c.value, c.min_amount, c.max_amount)

/** Product picker shared by the product-charge and schedule tabs (kept in the URL as ?product=CODE). */
function ProductPicker({ products, value, onChange }) {
  return (
    <FormField label="Product" name="product" as="select" value={value} onChange={(e) => onChange(e.target.value)}
      placeholder="Select product" className="min-w-[280px]" options={products.map((p) => ({ code: p.code, label: `${p.code} · ${p.name}` }))} />
  )
}

/** Charges set on one product (maker-checker): add, change, reactivate, deactivate. */
function ProductCharges({ params, setParams, canEdit, canSeeChanges }) {
  const refs = useAsync(() => Promise.all([getProducts(), listChargeTypes()]), [])
  const productCode = params.get('product') || ''
  const [products, chargeTypes] = refs.data ?? [[], []]
  const product = products.find((p) => p.code === productCode)
  const list = useAsync(() => (product ? Promise.all([
    listProductCharges(product.id),
    canSeeChanges ? listConfigChanges({ status: 'PENDING', type: PRODUCT_CHARGE_TYPE }) : Promise.resolve([]),
  ]) : Promise.resolve(null)), [product?.id])
  const [editing, setEditing] = useState(null) // { charge } ; charge null = add
  const [deactivating, setDeactivating] = useState(null)
  const [notice, setNotice] = useState(null)
  const [showInactive, setShowInactive] = useState(false)

  const choose = (code) => { setNotice(null); setParams((p) => { const n = new URLSearchParams(p); if (code) n.set('product', code); else n.delete('product'); return n }, { replace: true }) }
  const [charges, pendingChanges] = list.data ?? [[], []]
  const pending = Object.fromEntries(pendingChanges.filter((c) => c.configKey.startsWith(`${productCode}|`))
    .map((c) => [c.configKey.split('|')[1], c]))
  const newPending = Object.values(pending).filter((c) => c.action === 'CREATE')
  const rows = charges.filter((c) => showInactive || c.active)
  const typeName = (code) => chargeTypes.find((t) => t.code === code)?.name ?? code
  const requested = (change) => {
    setEditing(null); setDeactivating(null)
    setNotice(`Change request #${change.id} sent. It goes live after another admin approves it in Config approvals.`)
    list.reload()
  }

  if (refs.loading && !refs.data) return <Loader />
  return (
    <>
      <div className="mb-4 space-y-3">
        {refs.error && <Alert error={refs.error} />}
        {notice && <Alert tone="success">{notice}</Alert>}
        {Object.keys(pending).length > 0 && (
          <Alert tone="info">
            {Object.keys(pending).length} request{Object.keys(pending).length > 1 ? 's' : ''} for {productCode} waiting for approval
            {newPending.length > 0 && ` (new: ${newPending.map((c) => c.payload?.chargeCode).join(', ')})`}.{' '}
            <Link to="/admin/config-changes?status=PENDING&type=PRODUCT_CHARGE" className="font-semibold underline">Open Config approvals</Link>
          </Alert>
        )}
      </div>
      <Card bodyClassName="p-0"
        title={<ProductPicker products={products} value={productCode} onChange={choose} />}
        actions={product && (
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-[13px] font-medium">
              <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
              Show inactive
            </label>
            {canEdit && <Button size="sm" icon={Plus} onClick={() => setEditing({ charge: null })}>Add charge</Button>}
          </div>
        )}>
        {!product ? <EmptyState title="Pick a product to manage its charges" /> : list.loading && !list.data ? <Loader /> : list.error ? (
          <div className="p-4"><Alert error={list.error} /></div>
        ) : !rows.length ? <EmptyState title="No charges on this product" /> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="product-charge-table">
              <thead className="bg-brand-bg/60"><tr><th>Charge</th><th>Amount</th><th>GST</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map((c) => {
                  const p = pending[c.chargeCode]
                  return (
                    <tr key={c.chargeCode} className={c.active ? '' : 'text-brand-dim'}>
                      <td><p className="font-semibold">{typeName(c.chargeCode)}</p><p className="font-mono text-[11.5px] text-brand-dim">{c.chargeCode}</p></td>
                      <td>{amountText(c.calcType, c.value, c.minAmount, c.maxAmount)}</td>
                      <td>{c.gstApplicable ? '+ GST' : 'No GST'}</td>
                      <td>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${c.active ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-bg text-brand-slate'}`}>
                          {c.active ? 'Active' : 'Inactive'}</span>
                        {p && <span className="ml-2 rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B7791F]">Pending {ACTION_TEXT[p.action]}</span>}
                      </td>
                      <td>
                        {canEdit && !p && (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="secondary" onClick={() => setEditing({ charge: c })}>{c.active ? 'Edit' : 'Reactivate'}</Button>
                            {c.active && <Button size="sm" variant="ghost" onClick={() => setDeactivating(c)}>Deactivate</Button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && product && (
        <ProductChargeFormModal product={product} charge={editing.charge} chargeTypes={chargeTypes}
          existingCodes={new Set([...charges.map((c) => c.chargeCode), ...Object.keys(pending)])}
          onClose={() => setEditing(null)} onRequested={requested} />
      )}
      <ReasonRequestModal open={Boolean(deactivating)} title={`Remove ${deactivating?.chargeCode ?? ''} from ${productCode}`}
        send={(reason) => requestDeactivateProductCharge(product.id, deactivating.chargeCode, reason)}
        onClose={() => setDeactivating(null)} onRequested={requested}>
        Once approved, <b>{deactivating && typeName(deactivating.chargeCode)}</b> is no longer levied on new {productCode} loans.
      </ReasonRequestModal>
    </>
  )
}

function Schedule({ params, setParams }) {
  const products = useAsync(() => getProducts(), [])
  const productCode = params.get('product') || ''
  const schedule = useAsync(() => (productCode ? getScheduleOfCharges(productCode) : Promise.resolve(null)), [productCode])
  const choose = (code) => setParams((p) => { const n = new URLSearchParams(p); if (code) n.set('product', code); else n.delete('product'); return n }, { replace: true })
  const charges = schedule.data?.charges ?? []

  return (
    <Card bodyClassName="p-0"
      title={<ProductPicker products={products.data ?? []} value={productCode} onChange={choose} />}>
      {products.error && <div className="p-4"><Alert error={products.error} /></div>}
      {!productCode ? <EmptyState title="Pick a product to see its charges" /> : schedule.loading ? <Loader /> : schedule.error ? (
        <div className="p-4"><Alert error={schedule.error} /></div>
      ) : !charges.length ? <EmptyState title="No active charges for this product" /> : (
        <div className="overflow-x-auto">
          <table className="se-table w-full" data-testid="schedule-table">
            <thead className="bg-brand-bg/60"><tr><th>Charge</th><th>Levied</th><th>Amount</th><th>GST</th><th>Document · free/yr</th></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {charges.map((c) => (
                <tr key={c.charge_code}>
                  <td className="!whitespace-normal"><p className="font-semibold">{c.name}</p><p className="font-mono text-[11.5px] text-brand-dim">{c.charge_code}</p></td>
                  <td>{levyLabel(c.levy_point)}</td>
                  <td>{calcText(c)}</td>
                  <td>{c.gst_applicable ? '+ GST' : 'No GST'}</td>
                  <td>{c.document_type ? <>{documentLabel(c.document_type)} · {c.free_per_year} free</> : <span className="text-brand-dim">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

export default ChargeTypesPage
