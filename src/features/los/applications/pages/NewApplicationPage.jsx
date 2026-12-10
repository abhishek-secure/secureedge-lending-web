import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatInr } from '../../../../services/format'
import AddressFields from '../components/AddressFields'
import PersonFields from '../components/PersonFields'
import { addressErrors, EMPTY_PERSON, toPersonPayload } from '../components/personForm'
import { calculateEmi, createApplication } from '../services/applicationService'
import { getMaster, getProducts } from '../services/referenceDataService'

const CHANNELS = [{ code: 'BRANCH', label: 'Branch' }, { code: 'BC', label: 'BC point' }, { code: 'ONLINE', label: 'Online' }]

/** LOS stage 1: capture a new application and save it as DRAFT. */
function NewApplicationPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const refs = useAsync(() => Promise.all([getProducts(), getMaster('branches'), getMaster('LOAN_PURPOSE'), getMaster('EMPLOYMENT_TYPE')]), [])
  const [loan, setLoan] = useState({ channel: 'BRANCH', productCode: '', branchCode: '', requestedAmount: '', tenureMonths: '', purpose: '' })
  const [person, setPerson] = useState(EMPTY_PERSON)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [emi, setEmi] = useState(null)
  const [localErrors, setLocalErrors] = useState({})

  const [products, branches, purposes, employmentTypes] = refs.data ?? [[], [], [], []]
  const product = useMemo(() => products.find((p) => p.code === loan.productCode), [products, loan.productCode])

  // Default the branch to the user's own branch once masters load.
  useEffect(() => {
    if (!loan.branchCode && branches.length) {
      const own = branches.find((b) => b.id === user?.branchId)
      if (own) setLoan((l) => ({ ...l, branchCode: own.code }))
    }
  }, [branches, loan.branchCode, user])

  // Indicative EMI at the product card rate (debounced).
  useEffect(() => {
    setEmi(null)
    const amount = Number(loan.requestedAmount)
    const tenure = Number(loan.tenureMonths)
    if (!product || amount < 1000 || tenure < 1) return undefined
    const t = setTimeout(() => calculateEmi({ principal: amount, annualRatePercent: product.cardRate, tenureMonths: tenure })
      .then((r) => setEmi(r.emi)).catch(() => setEmi(null)), 400)
    return () => clearTimeout(t)
  }, [product, loan.requestedAmount, loan.tenureMonths])

  const set = (k) => (e) => setLoan({ ...loan, [k]: e.target.value })
  const fieldErrors = { ...(error?.fieldErrors?.() ?? {}), ...localErrors }

  const save = async (e) => {
    e.preventDefault()
    setError(null)
    // The current address is needed before submission (LOS-114): ask for it now, not at submit time.
    const addrErrors = addressErrors(person, 'primaryApplicant', true)
    setLocalErrors(addrErrors)
    if (Object.keys(addrErrors).length) {
      document.getElementById('f-primaryApplicant-address-line1')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setBusy(true)
    try {
      const created = await createApplication({
        ...loan,
        requestedAmount: Number(loan.requestedAmount),
        tenureMonths: Number(loan.tenureMonths),
        primaryApplicant: toPersonPayload(person),
      })
      navigate(`/los/applications/${created.applicationId}`, { replace: true, state: { created: created.applicationNo } })
    } catch (err) {
      setError(err)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setBusy(false)
    }
  }

  if (refs.loading) return <Loader full />
  return (
    <form onSubmit={save} noValidate>
      <PageHeader title="New Loan Application" subtitle="Saved as a draft. You can add co-applicants and submit from the next screen."
        back={<Link to="/los/applications" className="mb-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-blue"><ArrowLeft size={14} /> Applications</Link>}
        actions={<><Button variant="secondary" onClick={() => navigate('/los/applications')}>Discard</Button>
          <Button type="submit" loading={busy}>Save draft</Button></>} />

      <div className="space-y-5">
        {refs.error && <Alert error={refs.error} />}
        {error && !error.errors.length && <Alert error={error} />}
        {(error?.errors?.length > 0 || Object.keys(localErrors).length > 0) && <Alert>Please correct the highlighted fields.</Alert>}

        <Card title="Loan details">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Channel" name="channel" as="select" required options={CHANNELS} value={loan.channel} onChange={set('channel')} error={fieldErrors.channel} />
            <FormField label="Branch" name="branchCode" as="select" required value={loan.branchCode} onChange={set('branchCode')} error={fieldErrors.branchCode}
              options={branches.map((b) => ({ code: b.code, label: `${b.code} · ${b.label}` }))} />
            <FormField label="Product" name="productCode" as="select" required value={loan.productCode} onChange={set('productCode')} error={fieldErrors.productCode}
              options={products.map((p) => ({ code: p.code, label: p.name }))}
              hint={product && `${product.interestType.toLowerCase()} · card rate ${product.cardRate}% p.a.`} />
            <FormField label="Requested amount (₹)" name="requestedAmount" type="number" min="0" step="1000" required
              value={loan.requestedAmount} onChange={set('requestedAmount')} error={fieldErrors.requestedAmount}
              hint={product && `${formatInr(product.minAmount, { decimals: false })} – ${formatInr(product.maxAmount, { decimals: false })}`} />
            <FormField label="Tenure (months)" name="tenureMonths" type="number" min="1" required
              value={loan.tenureMonths} onChange={set('tenureMonths')} error={fieldErrors.tenureMonths}
              hint={product && `${product.minTenureMonths} – ${product.maxTenureMonths} months`} />
            <FormField label="Purpose" name="purpose" as="select" required options={purposes} value={loan.purpose} onChange={set('purpose')} error={fieldErrors.purpose} />
          </div>
          {emi && (
            <div className="mt-4 rounded-lg bg-brand-blueSoft px-4 py-3 text-[13px] text-brand-ink">
              Indicative EMI <b className="text-[15px]">{formatInr(emi)}</b> / month at the card rate. Final ROI is decided at sanction.
            </div>
          )}
        </Card>

        <Card title="Primary applicant">
          <PersonFields value={person} onChange={setPerson} errors={fieldErrors} prefix="primaryApplicant" employmentTypes={employmentTypes} />
        </Card>

        <Card title="Current address of the primary applicant">
          <p className="mb-4 text-[12.5px] text-brand-dim">
            Required before the application can be submitted. Saved as the customer&apos;s current address (used for letters and field visits).
          </p>
          <AddressFields value={person.address} onChange={(address) => { setPerson({ ...person, address }); setLocalErrors({}) }} errors={fieldErrors}
            prefix="primaryApplicant.address" required checkArea />
        </Card>
      </div>
    </form>
  )
}

export default NewApplicationPage
