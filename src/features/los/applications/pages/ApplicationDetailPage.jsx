import { ArrowLeft, Ban, Save, Send, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../../../services/format'
import AddApplicantModal from '../components/AddApplicantModal'
import CancelApplicationModal from '../components/CancelApplicationModal'
import KycPanel from '../../kyc/components/KycPanel'
import DocumentsPanel from '../../documents/components/DocumentsPanel'
import CreditPanel from '../../credit/components/CreditPanel'
import UnderwritingPanel from '../../underwriting/components/UnderwritingPanel'
import SanctionPanel from '../../sanction/components/SanctionPanel'
import DocumentationPanel from '../../documentation/DocumentationPanel'
import PreDisbursalPanel from '../../predisbursal/PreDisbursalPanel'
import AiResultsPanel from '../../../ai/AiResultsPanel'
import StatusBadge from '../components/StatusBadge'
import StatusTimeline from '../components/StatusTimeline'
import { getApplication, removeApplicant, submitApplication, updateDraft } from '../services/applicationService'
import { getMaster, getProducts } from '../services/referenceDataService'

/** Application 360 view: details, applicants, history and the actions allowed for this user. */
function ApplicationDetailPage() {
  const { id } = useParams()
  const location = useLocation()
  const app = useAsync(() => getApplication(id), [id])
  const refs = useAsync(() => Promise.all([getProducts(), getMaster('LOAN_PURPOSE'), getMaster('EMPLOYMENT_TYPE'),
    getMaster('RELATIONSHIP')]), [])
  const [modal, setModal] = useState(null) // 'add' | 'cancel' | 'submit'
  const [notice, setNotice] = useState(location.state?.created ? `Draft ${location.state.created} created.` : null)
  const [actionError, setActionError] = useState(null)
  const [busy, setBusy] = useState(false)

  const d = app.data
  if (app.loading && !d) return <Loader full />
  if (app.error) return <Alert error={app.error} />
  const [products, purposes, employmentTypes, relationships] = refs.data ?? [[], [], [], []]
  const primary = d.applicants.find((a) => a.role === 'PRIMARY')

  const run = async (fn, message) => {
    setBusy(true); setActionError(null)
    try {
      const result = await fn()
      if (result?.id) app.setData(result)
      else app.reload()
      setNotice(message)
      setModal(null)
    } catch (e) {
      setActionError(e)
      setModal(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        back={<Link to="/los/applications" className="mb-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-blue"><ArrowLeft size={14} /> Applications</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{d.applicationNo}<StatusBadge status={d.status} /></span>}
        subtitle={`${d.product.name} · ${d.branch.code} ${d.branch.name} · ${humanize(d.channel)} · created ${formatDate(d.applicationDate)}`}
        actions={<>
          {d.actions.canCancel && <Button variant="danger" icon={Ban} onClick={() => setModal('cancel')}>Cancel</Button>}
          {d.actions.canSubmit && <Button icon={Send} onClick={() => setModal('submit')}>Submit for KYC</Button>}
        </>} />

      <div className="mb-4 space-y-3">
        {notice && <Alert tone="success">{notice}</Alert>}
        <Alert error={actionError} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <LoanDetailsCard d={d} editable={d.actions.canEdit} products={products} purposes={purposes}
            employmentTypes={employmentTypes} primary={primary}
            onSaved={(updated) => { app.setData(updated); setNotice('Draft saved.') }} />

          {d.status !== 'DRAFT' && d.status !== 'CANCELLED' && (
            <KycPanel key={d.version} applicationId={d.id} onStageChange={async (message) => {
              // Show the message together with the refreshed application, never before it.
              app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          <AiResultsPanel key={`ai-${d.version}`} entityType="LOS_APPLICATION" entityId={d.id} />

          {['PRE_DISBURSAL_CHECK', 'READY_FOR_DISBURSAL', 'DISBURSED'].includes(d.status) && (
            <PreDisbursalPanel key={`pd-${d.version}`} applicationId={d.id} onStageChange={async (message) => {
              app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          {['SANCTIONED', 'CUSTOMER_ACCEPTED', 'DOCUMENTATION', 'PRE_DISBURSAL_CHECK', 'READY_FOR_DISBURSAL', 'DISBURSED'].includes(d.status) && (
            <DocumentationPanel key={`doc-${d.version}`} applicationId={d.id} onStageChange={async (message) => {
              app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          {['PENDING_SANCTION', 'QUERY_RAISED', 'SANCTIONED', 'EXPIRED', 'CUSTOMER_ACCEPTED', 'DOCUMENTATION',
            'PRE_DISBURSAL_CHECK', 'READY_FOR_DISBURSAL', 'DISBURSED'].includes(d.status) && (
            <SanctionPanel key={`sn-${d.version}`} applicationId={d.id} onStageChange={async (message, sameStage) => {
              if (!sameStage) app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          {['UNDERWRITING', 'DEVIATION_APPROVAL', 'PENDING_SANCTION', 'QUERY_RAISED', 'SANCTIONED', 'EXPIRED',
            'CUSTOMER_ACCEPTED', 'DOCUMENTATION', 'PRE_DISBURSAL_CHECK', 'READY_FOR_DISBURSAL', 'DISBURSED'].includes(d.status) && (
            <UnderwritingPanel key={`uw-${d.version}`} applicationId={d.id} onStageChange={async (message) => {
              app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          {!['DRAFT', 'CANCELLED', 'KYC_PENDING', 'KYC_VERIFIED', 'DOCS_PENDING'].includes(d.status) && (
            <CreditPanel key={`credit-${d.version}`} applicationId={d.id} onStageChange={async (message) => {
              app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          {d.status !== 'CANCELLED' && (
            <DocumentsPanel key={`docs-${d.version}`} applicationId={d.id} onStageChange={async (message) => {
              app.setData(await getApplication(d.id))
              setNotice(message)
            }} />
          )}

          <Card title={`Applicants (${d.applicants.length})`}
            actions={d.actions.canEdit && <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => setModal('add')}>Add co-applicant / guarantor</Button>}
            bodyClassName="p-0">
            <div className="overflow-x-auto">
              <table className="se-table w-full">
                <thead className="bg-brand-bg/60"><tr><th>Name</th><th>Role</th><th>PAN</th><th>Mobile</th><th>Employment &amp; income</th><th /></tr></thead>
                <tbody className="divide-y divide-brand-border">
                  {d.applicants.map((a) => (
                    <tr key={a.id}>
                      <td className="font-semibold">{a.name}<div className="text-[11.5px] font-normal text-brand-dim">{a.cifNo} · DOB {formatDate(a.dob)}</div></td>
                      <td>{humanize(a.role)}{a.relationship && <div className="text-[11.5px] text-brand-dim">{humanize(a.relationship)}</div>}</td>
                      <td className="font-mono text-[12.5px]">{a.panMasked}</td>
                      <td className="font-mono text-[12.5px]">{a.mobileMasked}</td>
                      <td>
                        {humanize(a.employmentType)} · <b>{formatInr(a.monthlyIncome, { decimals: false })}</b>/m
                        <div className="text-[11.5px] text-brand-dim">{[a.employer, !a.incomeConsidered && 'income not considered'].filter(Boolean).join(' · ') || '—'}</div>
                      </td>
                      <td className="text-right">
                        {d.actions.canEdit && a.role !== 'PRIMARY' && (
                          <button type="button" aria-label={`Remove ${a.name}`} className="rounded p-1.5 text-brand-dim hover:bg-brand-redSoft hover:text-brand-red"
                            onClick={() => run(() => removeApplicant(d.id, a.id), `${a.name} removed.`)}><Trash2 size={16} /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Summary">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
              <dt className="text-brand-dim">Requested</dt><dd className="text-right font-semibold">{formatInr(d.loan.requestedAmount, { decimals: false })}</dd>
              <dt className="text-brand-dim">Tenure</dt><dd className="text-right">{d.loan.tenureMonths} months</dd>
              <dt className="text-brand-dim">Card rate</dt><dd className="text-right">{d.product.cardRate}% p.a.</dd>
              <dt className="text-brand-dim">Indicative EMI</dt><dd className="text-right font-semibold text-brand-red">{formatInr(d.loan.indicativeEmi)}</dd>
              <dt className="text-brand-dim">Purpose</dt><dd className="text-right">{humanize(d.loan.purpose)}</dd>
              <dt className="text-brand-dim">Submitted</dt><dd className="text-right">{formatDateTime(d.submittedAt)}</dd>
              <dt className="text-brand-dim">In stage since</dt><dd className="text-right">{formatDateTime(d.stageEnteredAt)}</dd>
              {d.cancelReasonCode && <><dt className="text-brand-dim">Cancel reason</dt><dd className="text-right">{humanize(d.cancelReasonCode)}</dd></>}
              {d.rejectionReasonCode && <><dt className="text-brand-dim">Rejection reason</dt><dd className="text-right">{humanize(d.rejectionReasonCode)}</dd></>}
            </dl>
          </Card>
          <Card title="Status history"><StatusTimeline history={d.history} /></Card>
        </div>
      </div>

      <AddApplicantModal open={modal === 'add'} applicationId={d.id} onClose={() => setModal(null)}
        onAdded={() => { app.reload(); setNotice('Applicant added.') }} relationships={relationships} employmentTypes={employmentTypes} />
      <CancelApplicationModal open={modal === 'cancel'} applicationId={d.id} onClose={() => setModal(null)}
        onCancelled={(updated) => { app.setData(updated); setNotice('Application cancelled.') }} />
      <Modal open={modal === 'submit'} title="Submit application?" onClose={() => setModal(null)} busy={busy}
        footer={<><Button variant="secondary" onClick={() => setModal(null)} disabled={busy}>Not yet</Button>
          <Button icon={Send} loading={busy} onClick={() => run(() => submitApplication(d.id), 'Submitted. The application is now in KYC verification.')}>Submit</Button></>}>
        <p className="text-[13.5px] text-brand-slate">
          After submission the loan details and applicants can no longer be edited here. The application moves to
          <b> KYC Pending</b> for verification.
        </p>
      </Modal>
    </>
  )
}

/** Loan terms + primary applicant income; editable only while DRAFT (auto-save via PUT). */
function LoanDetailsCard({ d, editable, products, purposes, employmentTypes, primary, onSaved }) {
  const initial = () => ({
    productCode: d.product.code, requestedAmount: d.loan.requestedAmount, tenureMonths: d.loan.tenureMonths,
    purpose: d.loan.purpose, employmentType: primary?.employmentType ?? '', employer: primary?.employer ?? '',
    monthlyIncome: primary?.monthlyIncome ?? '',
  })
  const [form, setForm] = useState(initial)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setForm(initial()), [d.version])

  const dirty = JSON.stringify(form) !== JSON.stringify(initial())
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const fe = error?.fieldErrors?.() ?? {}

  const save = async () => {
    setBusy(true); setError(null)
    try {
      onSaved(await updateDraft(d.id, {
        ...form, requestedAmount: Number(form.requestedAmount), tenureMonths: Number(form.tenureMonths),
        employmentType: form.employmentType || null, employer: form.employer || null,
        monthlyIncome: form.monthlyIncome === '' ? null : Number(form.monthlyIncome),
      }))
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Loan details" actions={editable && <Button size="sm" icon={Save} loading={busy} disabled={!dirty} onClick={save}>Save draft</Button>}>
      <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Product" name="productCode" as="select" options={products.map((p) => ({ code: p.code, label: p.name }))}
          value={form.productCode} onChange={set('productCode')} error={fe.productCode} />
        <FormField label="Requested amount (₹)" name="requestedAmount" type="number" value={form.requestedAmount} onChange={set('requestedAmount')}
          error={fe.requestedAmount} hint={`${formatInr(d.product.minAmount, { decimals: false })} – ${formatInr(d.product.maxAmount, { decimals: false })}`} />
        <FormField label="Tenure (months)" name="tenureMonths" type="number" value={form.tenureMonths} onChange={set('tenureMonths')}
          error={fe.tenureMonths} hint={`${d.product.minTenureMonths} – ${d.product.maxTenureMonths} months`} />
        <FormField label="Purpose" name="purpose" as="select" options={purposes} value={form.purpose} onChange={set('purpose')} error={fe.purpose} />
        <FormField label="Primary: employment type" name="employmentType" as="select" options={employmentTypes}
          value={form.employmentType} onChange={set('employmentType')} error={fe.employmentType} />
        <FormField label="Primary: net monthly income (₹)" name="monthlyIncome" type="number" value={form.monthlyIncome}
          onChange={set('monthlyIncome')} error={fe.monthlyIncome} />
        <FormField label="Primary: employer" name="employer" value={form.employer} onChange={set('employer')} className="sm:col-span-2 lg:col-span-3" />
      </fieldset>
      {error && !error.errors.length && <div className="mt-4"><Alert error={error} /></div>}
      {!editable && <p className="mt-4 text-[12px] text-brand-dim">Read-only: the application is no longer a draft.</p>}
    </Card>
  )
}

export default ApplicationDetailPage
