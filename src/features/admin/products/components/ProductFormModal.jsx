import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import {
  CATEGORIES, EMI_ROUNDINGS, INTEREST_METHODS, INTEREST_TYPES, createProduct, todayIso, updateProduct,
} from '../services/productAdminService'

const STATUSES = [{ code: 'true', label: 'Active' }, { code: 'false', label: 'Inactive (not offered)' }]

/** API keeps FOIR / LTV as fractions (0.5); the form shows percentages (50). */
const toPct = (f) => (f == null ? '' : String(Number((Number(f) * 100).toFixed(2))))
const toFraction = (pct) => (pct === '' ? null : Math.round(Number(pct) * 100) / 10000)
const num = (v) => (v === '' ? null : Number(v))
const str = (v) => (v == null ? '' : String(v))

function Section({ title, children }) {
  return (
    <div>
      <h4 className="mb-3 text-[12px] font-bold uppercase tracking-wide text-brand-dim">{title}</h4>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </div>
  )
}

/**
 * Create a product, edit a version, or create a new version of a product.
 * `mode`: 'new' | 'edit' | 'version'; `product` is the version edited or copied.
 *
 * The backend overwrites every field on update, but its ProductDto does not return `benchmark` and
 * `spread`. When they are missing, a floating-rate product must have them re-entered, otherwise the
 * save would clear them.
 */
function ProductFormModal({ mode, product, onClose, onSaved }) {
  const isEdit = mode === 'edit'
  const isVersion = mode === 'version'
  const rateUnknown = Boolean(product) && !('benchmark' in product)
  const [form, setForm] = useState(() => ({
    code: product?.code ?? '',
    name: product?.name ?? '',
    category: product?.category ?? '',
    secured: product?.secured ?? false,
    minAmount: str(product?.minAmount),
    maxAmount: str(product?.maxAmount),
    minTenureMonths: str(product?.minTenureMonths),
    maxTenureMonths: str(product?.maxTenureMonths),
    interestType: product?.interestType ?? 'FIXED',
    interestMethod: product?.interestMethod ?? 'REDUCING',
    benchmark: product?.benchmark ?? '',
    spread: str(product?.spread),
    cardRate: str(product?.cardRate),
    emiRounding: product?.emiRounding ?? 'NEAREST_RUPEE',
    effectiveFrom: isEdit ? product.effectiveFrom : todayIso(),
    effectiveTo: isEdit ? (product.effectiveTo ?? '') : '',
    active: isEdit ? String(product.active) : 'true',
    maxFoir: toPct(product?.maxFoir ?? (product ? null : 0.5)),
    maxLtv: toPct(product?.maxLtv),
  }))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (name, transform = (v) => v) => (e) => setForm((f) => ({ ...f, [name]: transform(e.target.value) }))
  const floating = form.interestType === 'FLOATING'
  const missingRequired = form.active === '' || (floating && (!form.benchmark.trim() || form.spread === ''))

  const save = async () => {
    setBusy(true); setError(null)
    const body = {
      code: form.code.trim(),
      name: form.name.trim(),
      category: form.category,
      secured: form.secured,
      minAmount: num(form.minAmount),
      maxAmount: num(form.maxAmount),
      minTenureMonths: num(form.minTenureMonths),
      maxTenureMonths: num(form.maxTenureMonths),
      interestType: form.interestType,
      interestMethod: form.interestMethod,
      benchmark: floating ? form.benchmark.trim() : null,
      spread: floating ? num(form.spread) : null,
      cardRate: num(form.cardRate),
      emiRounding: form.emiRounding,
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo || null,
      active: form.active === 'true',
      maxFoir: toFraction(form.maxFoir),
      maxLtv: form.secured ? toFraction(form.maxLtv) : null,
    }
    try {
      const saved = isEdit ? await updateProduct(product.id, body) : await createProduct(body)
      onSaved(saved, isEdit ? `Product ${saved.code} updated.`
        : isVersion ? `New version of ${saved.code} from ${saved.effectiveFrom} created.` : `Product ${saved.code} created.`)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const fe = error?.fieldErrors?.() ?? {}
  const title = isEdit ? `Edit product · ${product.code} (from ${product.effectiveFrom})`
    : isVersion ? `New version · ${product.code}` : 'New product'
  return (
    <Modal open title={title} onClose={onClose} busy={busy} width="max-w-3xl"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={missingRequired} onClick={save}>{isEdit ? 'Save changes' : 'Create'}</Button>
      </>}>
      <div className="space-y-6">
        {isEdit && (
          <Alert tone="info">Changes apply to new applications straight away. To change terms from a later date,
            use <strong>New version</strong> instead.</Alert>
        )}
        {isVersion && (
          <Alert tone="info">The new version is copied from the version starting {product.effectiveFrom}. From its
            effective date, new applications use it instead of older versions.</Alert>
        )}
        {rateUnknown && floating && (
          <Alert tone="info">The server did not send this product's benchmark and spread. Enter them again before
            saving, otherwise they would be cleared.</Alert>
        )}

        <Section title="Product">
          {isEdit || isVersion ? (
            <FormField label="Code" name="code" value={form.code} disabled readOnly hint="Code cannot be changed" />
          ) : (
            <FormField label="Code" name="code" required value={form.code} autoComplete="off" maxLength={30}
              onChange={set('code', (v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))} error={fe.code}
              hint="2–30 characters: A–Z, 0–9, _ (e.g. PL_SALARIED)" />
          )}
          <FormField label="Name" name="name" required value={form.name} maxLength={150} onChange={set('name')} error={fe.name} />
          <FormField label="Category" name="category" as="select" required options={CATEGORIES} value={form.category}
            onChange={set('category')} error={fe.category} placeholder="Select category" />
          <div className="flex items-end pb-2.5">
            <label className="flex items-center gap-2 text-[13px] font-medium">
              <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.secured}
                onChange={(e) => setForm((f) => ({ ...f, secured: e.target.checked }))} />
              Secured (backed by collateral)
            </label>
          </div>
        </Section>

        <Section title="Limits">
          <FormField label="Minimum amount (₹)" name="minAmount" type="number" min={1000} step="1000" required
            value={form.minAmount} onChange={set('minAmount')} error={fe.minAmount} hint="At least ₹1,000" />
          <FormField label="Maximum amount (₹)" name="maxAmount" type="number" min={1000} step="1000" required
            value={form.maxAmount} onChange={set('maxAmount')} error={fe.maxAmount} />
          <FormField label="Minimum tenure (months)" name="minTenureMonths" type="number" min={1} max={480} required
            value={form.minTenureMonths} onChange={set('minTenureMonths')} error={fe.minTenureMonths} />
          <FormField label="Maximum tenure (months)" name="maxTenureMonths" type="number" min={1} max={480} required
            value={form.maxTenureMonths} onChange={set('maxTenureMonths')} error={fe.maxTenureMonths} hint="Up to 480" />
          <FormField label="Maximum FOIR (%)" name="maxFoir" type="number" min={5} max={100} step="0.5" required
            value={form.maxFoir} onChange={set('maxFoir')} error={fe.maxFoir}
            hint="Share of net income all EMIs (including this loan) may use" />
          {form.secured && (
            <FormField label="Maximum LTV (%)" name="maxLtv" type="number" min={5} max={100} step="0.5" required
              value={form.maxLtv} onChange={set('maxLtv')} error={fe.maxLtv} hint="Loan as a share of collateral value" />
          )}
        </Section>

        <Section title="Interest">
          <FormField label="Interest type" name="interestType" as="select" required options={INTEREST_TYPES}
            value={form.interestType} onChange={set('interestType')} error={fe.interestType} />
          <FormField label="Interest method" name="interestMethod" as="select" required options={INTEREST_METHODS}
            value={form.interestMethod} onChange={set('interestMethod')} error={fe.interestMethod} />
          {floating && (<>
            <FormField label="Benchmark" name="benchmark" required value={form.benchmark} maxLength={30}
              onChange={set('benchmark', (v) => v.toUpperCase())} error={fe.benchmark} hint="e.g. REPO, MCLR, T-BILL" />
            <FormField label="Spread (%)" name="spread" type="number" step="0.01" min={0} required
              value={form.spread} onChange={set('spread')} error={fe.spread} hint="Added to the benchmark rate" />
          </>)}
          <FormField label="Card rate (% a year)" name="cardRate" type="number" step="0.01" min={0} max={60} required
            value={form.cardRate} onChange={set('cardRate')} error={fe.cardRate}
            hint="Indicative rate shown before credit assessment" />
          <FormField label="EMI rounding" name="emiRounding" as="select" required options={EMI_ROUNDINGS}
            value={form.emiRounding} onChange={set('emiRounding')} error={fe.emiRounding} />
        </Section>

        <Section title="Validity">
          {isEdit ? (
            <FormField label="Effective from" name="effectiveFrom" value={form.effectiveFrom} disabled readOnly
              hint="Cannot be changed; create a new version instead" />
          ) : (
            <FormField label="Effective from" name="effectiveFrom" type="date" required value={form.effectiveFrom}
              onChange={set('effectiveFrom')} error={fe.effectiveFrom} />
          )}
          <FormField label="Effective to" name="effectiveTo" type="date" value={form.effectiveTo} min={form.effectiveFrom}
            onChange={set('effectiveTo')} error={fe.effectiveTo} hint="Leave empty for no end date" />
          <FormField label="Status" name="active" as="select" required options={STATUSES} value={form.active}
            onChange={set('active')} error={fe.active} />
        </Section>

        <Alert error={error && !error.errors.length ? error : null} />
      </div>
    </Modal>
  )
}

export default ProductFormModal
