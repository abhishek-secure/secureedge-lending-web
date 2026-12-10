import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
import { TASK_ROLES, roleLabel } from '../../../tasks/taskService'
import { typeLabel } from '../../branches/services/branchAdminService'
import { listConfigChanges } from '../../configChanges/services/configChangeService'
import { getRoles } from '../../users/services/userAdminService'
import DeactivateRuleModal from '../components/DeactivateRuleModal'
import RuleFormModal from '../components/RuleFormModal'
import { CONFIG_TYPE, listRules, pendingByRule, scopeOf } from '../services/delegationService'

const ACTION_TEXT = { CREATE: 'new rule', UPDATE: 'change', DELETE: 'deactivation' }

/**
 * Delegation matrix (who may sanction how much, at which branch level). One ladder per product, plus the
 * default ladder used by products without their own rows. Changes are maker-checker via Config approvals.
 */
function DelegationMatrixPage() {
  const { can } = useAuth()
  const canEdit = can('ADMIN_POLICY:UPDATE')
  const canSeeChanges = can('ADMIN_CONFIG:VIEW')

  const data = useAsync(() => Promise.all([
    listRules(),
    getProducts().catch(() => []),
    canSeeChanges ? listConfigChanges({ status: 'PENDING', type: CONFIG_TYPE }) : Promise.resolve([]),
    can('ADMIN_USER:VIEW') ? getRoles().then((rs) => rs.map((r) => ({ code: r.code, label: r.name }))).catch(() => TASK_ROLES) : Promise.resolve(TASK_ROLES),
  ]), [])
  const [showInactive, setShowInactive] = useState(false)
  const [form, setForm] = useState(null) // { rule } | { scope }
  const [deactivating, setDeactivating] = useState(null)
  const [notice, setNotice] = useState(null)

  const [rules, products, pendingChanges, roles] = data.data ?? [[], [], [], TASK_ROLES]
  const pending = pendingByRule(pendingChanges)
  const productName = (code) => products.find((p) => p.code === code)?.name

  // Default matrix first, then products alphabetically; each ladder by rank.
  const scopes = useMemo(() => {
    const groups = new Map()
    for (const r of rules) {
      if (!showInactive && !r.active) continue
      const k = scopeOf(r)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push(r)
    }
    return [...groups.entries()].sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)))
      .map(([scope, list]) => [scope, list.sort((x, y) => x.rank - y.rank || Number(y.active) - Number(x.active))])
  }, [rules, showInactive])

  const requested = (change) => {
    setForm(null); setDeactivating(null)
    setNotice(`Change request #${change.id} sent. It goes live after another admin approves it in Config approvals.`)
    data.reload()
  }
  const roleName = (code) => roles.find((r) => r.code === code)?.label ?? roleLabel(code)

  if (data.loading && !data.data) return <Loader full />
  return (
    <>
      <PageHeader title="Delegation matrix"
        subtitle="Who may sanction how much, at which branch level. Each product can have its own ladder; others use the default."
        actions={canEdit && <Button icon={Plus} onClick={() => setForm({ scope: '' })}>New rule</Button>} />

      <div className="mb-4 space-y-3">
        {data.error && <Alert error={data.error} />}
        {notice && <Alert tone="success">{notice}</Alert>}
        {pendingChanges.length > 0 && (
          <Alert tone="info">
            {pendingChanges.length} change request{pendingChanges.length > 1 ? 's are' : ' is'} waiting for approval
            {pending.new.length > 0 && ` (including ${pending.new.length} new rule${pending.new.length > 1 ? 's' : ''})`}.{' '}
            <Link to="/admin/config-changes?status=PENDING&type=DELEGATION" className="font-semibold underline">Open Config approvals</Link>
          </Alert>
        )}
        <label className="inline-flex items-center gap-2 text-[13px] font-medium">
          <input type="checkbox" className="h-4 w-4 accent-brand-red" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Show inactive rules
        </label>
      </div>

      {!scopes.length ? <Card><EmptyState title="No delegation rules" /></Card> : (
        <div className="space-y-5">
          {scopes.map(([scope, list]) => (
            <Card key={scope || 'default'} bodyClassName="p-0"
              title={scope ? <>{scope}{productName(scope) && <span className="font-normal text-brand-dim"> · {productName(scope)}</span>}</> : 'Default matrix'}
              actions={canEdit && <Button size="sm" variant="secondary" icon={Plus} onClick={() => setForm({ scope })}>Add level</Button>}>
              <div className="overflow-x-auto">
                <table className="se-table w-full" data-testid={`ladder-${scope || 'default'}`}>
                  <thead className="bg-brand-bg/60">
                    <tr><th>Rank</th><th>Role</th><th>Branch level</th><th className="text-right">Max amount</th><th>Max deviation</th><th>Status</th>
                      <th><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {list.map((r) => {
                      const p = pending[`id:${r.id}`]
                      return (
                        <tr key={r.id} className={r.active ? '' : 'text-brand-dim'}>
                          <td className="font-semibold">{r.rank}</td>
                          <td>{roleName(r.roleCode)}</td>
                          <td>{typeLabel(r.branchType)}</td>
                          <td className="text-right font-semibold">{formatInr(r.maxAmount, { decimals: false })}</td>
                          <td>{r.maxDeviationLevel === 0 ? 'None' : `Up to L${r.maxDeviationLevel}`}</td>
                          <td>
                            <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${r.active ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-bg text-brand-slate'}`}>
                              {r.active ? 'Active' : 'Inactive'}</span>
                            {p && <span className="ml-2 rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B7791F]">
                              Pending {ACTION_TEXT[p.action] ?? 'change'}</span>}
                          </td>
                          <td>
                            {canEdit && r.active && !p && (
                              <div className="flex justify-end gap-2">
                                <Button size="sm" variant="secondary" onClick={() => setForm({ rule: r })}>Edit</Button>
                                <Button size="sm" variant="ghost" onClick={() => setDeactivating(r)}>Deactivate</Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {form && (
        <RuleFormModal open rule={form.rule ?? null} defaultScope={form.scope ?? ''} rules={rules} products={products} roles={roles}
          onClose={() => setForm(null)} onRequested={requested} />
      )}
      <DeactivateRuleModal rule={deactivating} onClose={() => setDeactivating(null)} onRequested={requested} />
    </>
  )
}

export default DelegationMatrixPage
