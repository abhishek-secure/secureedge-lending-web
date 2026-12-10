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
import { getMaster, getProducts } from '../../../los/applications/services/referenceDataService'
import ReasonRequestModal from '../../configChanges/components/ReasonRequestModal'
import { listConfigChanges } from '../../configChanges/services/configChangeService'
import ChecklistItemModal from '../components/ChecklistItemModal'
import { APPLICANT_ROLES, CONFIG_TYPE, effectiveChecklist, getChecklist, requestDeactivateItem } from '../services/checklistService'

const SOURCE = {
  DEFAULT: ['Default', 'bg-brand-bg text-brand-slate'],
  OVERRIDE: ['Product override', 'bg-brand-blueSoft text-brand-blue'],
  PRODUCT: ['Product only', 'bg-brand-blueSoft text-brand-blue'],
}
const ACTION_TEXT = { CREATE: 'new', UPDATE: 'change', DELETE: 'removal' }

/**
 * Documents an application must collect, per product and applicant role. Shows the checklist the product's
 * applications actually get: the all-product defaults, overridden or extended by the product's own rows.
 */
function ChecklistPage() {
  const { can } = useAuth()
  const canEdit = can('ADMIN_PRODUCT:UPDATE')
  const canSeeChanges = can('ADMIN_CONFIG:VIEW')
  const [params, setParams] = useSearchParams()
  const productCode = params.get('product') || ''

  const refs = useAsync(() => Promise.all([getProducts(), getMaster('DOCUMENT_TYPE').catch(() => [])]), [])
  const [products, docTypes] = refs.data ?? [[], []]
  const product = products.find((p) => p.code === productCode)
  const data = useAsync(() => (product ? Promise.all([
    getChecklist(product.id),
    canSeeChanges ? listConfigChanges({ status: 'PENDING', type: CONFIG_TYPE }) : Promise.resolve([]),
  ]) : Promise.resolve(null)), [product?.id])

  const [editing, setEditing] = useState(null) // { line, role }
  const [removing, setRemoving] = useState(null)
  const [notice, setNotice] = useState(null)

  const choose = (code) => { setNotice(null); setParams((p) => { const n = new URLSearchParams(p); if (code) n.set('product', code); else n.delete('product'); return n }, { replace: true }) }
  const [checklist, pendingChanges] = data.data ?? [null, []]
  const { byRole, inactive } = effectiveChecklist(checklist)
  // Pending requests of this product, keyed "ROLE|DOC" (config key is "PRODUCT|ROLE|DOC").
  const pending = Object.fromEntries(pendingChanges.filter((c) => c.configKey.startsWith(`${productCode}|`))
    .map((c) => [c.configKey.slice(productCode.length + 1), c]))
  const taken = new Set([...Object.values(byRole).flat().map((l) => `${l.applicantRole}|${l.docType}`), ...Object.keys(pending)])
  const docLabel = (code) => docTypes.find((d) => d.code === code)?.label ?? code
  const requested = (change) => {
    setEditing(null); setRemoving(null)
    setNotice(`Change request #${change.id} sent. It goes live after another admin approves it in Config approvals.`)
    data.reload()
  }

  if (refs.loading && !refs.data) return <Loader full />
  return (
    <>
      <PageHeader title="Document checklist"
        subtitle="Documents each product's applications must collect. Defaults apply to every product unless the product overrides them." />
      <div className="mb-4 space-y-3">
        {refs.error && <Alert error={refs.error} />}
        {notice && <Alert tone="success">{notice}</Alert>}
        {Object.keys(pending).length > 0 && (
          <Alert tone="info">
            {Object.keys(pending).length} checklist request{Object.keys(pending).length > 1 ? 's' : ''} for {productCode} waiting for approval.{' '}
            <Link to="/admin/config-changes?status=PENDING&type=DOC_CHECKLIST" className="font-semibold underline">Open Config approvals</Link>
          </Alert>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <FormField label="Product" name="product" as="select" value={productCode} onChange={(e) => choose(e.target.value)}
            placeholder="Select product" className="min-w-[280px]" options={products.map((p) => ({ code: p.code, label: `${p.code} · ${p.name}` }))} />
          {product && canEdit && <Button icon={Plus} onClick={() => setEditing({ line: null, role: 'PRIMARY' })}>Add document</Button>}
        </div>
      </div>

      {!product ? <Card><EmptyState title="Pick a product to see its document checklist" /></Card>
        : data.loading && !data.data ? <Loader /> : data.error ? <Alert error={data.error} /> : (
          <div className="space-y-5">
            {APPLICANT_ROLES.map((role) => (
              <Card key={role.code} title={role.label} bodyClassName="p-0"
                actions={canEdit && <Button size="sm" variant="secondary" icon={Plus} onClick={() => setEditing({ line: null, role: role.code })}>Add</Button>}>
                {!byRole[role.code]?.length ? <p className="px-5 py-4 text-[12.5px] text-brand-dim">No documents required.</p> : (
                  <div className="overflow-x-auto">
                    <table className="se-table w-full" data-testid={`checklist-${role.code}`}>
                      <thead className="bg-brand-bg/60"><tr><th>Order</th><th>Document</th><th>Required</th><th>Source</th><th><span className="sr-only">Actions</span></th></tr></thead>
                      <tbody className="divide-y divide-brand-border">
                        {byRole[role.code].map((l) => {
                          const p = pending[`${l.applicantRole}|${l.docType}`]
                          const [srcLabel, srcCls] = SOURCE[l.source]
                          return (
                            <tr key={l.docType}>
                              <td className="font-semibold">{l.sortOrder}</td>
                              <td><p className="font-semibold">{docLabel(l.docType)}</p><p className="font-mono text-[11.5px] text-brand-dim">{l.docType}</p></td>
                              <td>{l.mandatory ? <span className="font-semibold text-brand-redDark">Mandatory</span> : 'Optional'}</td>
                              <td>
                                <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${srcCls}`}>{srcLabel}</span>
                                {l.source === 'OVERRIDE' && <span className="block text-[11px] text-brand-dim">default: {l.base.mandatory ? 'mandatory' : 'optional'}, order {l.base.sortOrder}</span>}
                                {p && <span className="ml-2 rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B7791F]">Pending {ACTION_TEXT[p.action]}</span>}
                              </td>
                              <td>
                                {canEdit && !p && (
                                  <div className="flex justify-end gap-2">
                                    <Button size="sm" variant="secondary" onClick={() => setEditing({ line: l })}>{l.source === 'DEFAULT' ? 'Override' : 'Edit'}</Button>
                                    {l.own && <Button size="sm" variant="ghost" onClick={() => setRemoving(l)}>{l.source === 'OVERRIDE' ? 'Use default' : 'Remove'}</Button>}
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
            ))}

            {inactive.length > 0 && (
              <Card title="Removed product rows" bodyClassName="p-0">
                <table className="se-table w-full">
                  <thead className="bg-brand-bg/60"><tr><th>Applicant</th><th>Document</th><th>Was</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody className="divide-y divide-brand-border">
                    {inactive.map((r) => (
                      <tr key={r.id} className="text-brand-dim">
                        <td>{APPLICANT_ROLES.find((x) => x.code === r.applicantRole)?.label ?? r.applicantRole}</td>
                        <td>{docLabel(r.docType)}</td>
                        <td>{r.mandatory ? 'Mandatory' : 'Optional'}, order {r.sortOrder}</td>
                        <td>{canEdit && !pending[`${r.applicantRole}|${r.docType}`] && (
                          <div className="flex justify-end"><Button size="sm" variant="secondary"
                            onClick={() => setEditing({ line: { ...r, source: 'PRODUCT', own: r } })}>Reactivate</Button></div>
                        )}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </div>
        )}

      {editing && product && (
        <ChecklistItemModal product={product} line={editing.line} role={editing.role} docTypes={docTypes} taken={taken}
          onClose={() => setEditing(null)} onRequested={requested} />
      )}
      <ReasonRequestModal open={Boolean(removing)}
        title={removing?.source === 'OVERRIDE' ? `Use the default for ${removing && docLabel(removing.docType)}` : `Remove ${removing ? docLabel(removing.docType) : ''}`}
        send={(reason) => requestDeactivateItem(product.id, removing.applicantRole, removing.docType, reason)}
        onClose={() => setRemoving(null)} onRequested={requested}>
        {removing?.source === 'OVERRIDE'
          ? <>Once approved, {productCode} goes back to the default: {removing.base.mandatory ? 'mandatory' : 'optional'}, order {removing.base.sortOrder}.</>
          : <>Once approved, new {productCode} applications no longer ask for this document.</>}
      </ReasonRequestModal>
    </>
  )
}

export default ChecklistPage
