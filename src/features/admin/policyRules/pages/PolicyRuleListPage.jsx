import { ChevronDown, ChevronRight, CopyPlus, Plus, Search } from 'lucide-react'
import { Fragment, useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate } from '../../../../services/format'
import { getMaster, getProducts } from '../../../los/applications/services/referenceDataService'
import { todayIso } from '../../products/services/productAdminService'
import RuleVersionModal from '../components/RuleVersionModal'
import { effectiveVersion, getPolicyCatalogue, groupKey, versionState } from '../services/policyRuleService'

const BADGE = {
  current: ['In effect', 'bg-brand-greenSoft text-brand-green'],
  scheduled: ['Scheduled', 'bg-brand-blueSoft text-brand-blue'],
  replaced: ['Replaced', 'bg-brand-bg text-brand-slate'],
  inactive: ['Inactive', 'bg-brand-bg text-brand-slate'],
}

function StateBadge({ state }) {
  const [label, cls] = BADGE[state]
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${cls}`}>{label}</span>
}

function Outcome({ rule }) {
  return rule.severity === 'HARD_REJECT'
    ? <span className="whitespace-nowrap rounded-full bg-brand-redSoft px-2.5 py-0.5 text-[11.5px] font-bold text-brand-redDark">Hard reject · {rule.rejectReasonCode}</span>
    : <span className="whitespace-nowrap rounded-full bg-brand-amberSoft px-2.5 py-0.5 text-[11.5px] font-bold text-brand-orange">Deviation L{rule.level}</span>
}

/** Optional lists: a user with policy view only may not be allowed to read products or reasons. */
const optional = (promise) => promise.catch(() => [])

/** Credit policy rules: one row per rule (its version in effect), with its version history. */
function PolicyRuleListPage() {
  const { can } = useAuth()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('') // '' all | '*' all-products rules | product code
  const [severity, setSeverity] = useState('')
  const [expanded, setExpanded] = useState(() => new Set())
  const [editing, setEditing] = useState(null) // null | 'new' | RuleView to copy
  const [notice, setNotice] = useState(null)
  const catalogue = useAsync(() => getPolicyCatalogue(), [])
  const refs = useAsync(() => Promise.all([optional(getProducts()), optional(getMaster('reason-REJECTION'))]), [])
  const canAdd = can('ADMIN_POLICY:UPDATE')

  const today = todayIso()
  const [products, reasons] = refs.data ?? [[], []]
  const productName = (code) => products.find((p) => p.code === code)?.name ?? code
  const rules = catalogue.data?.rules ?? []
  const variables = catalogue.data?.variables ?? []

  // One entry per rule (code + product scope); the API already sorts by code, product, newest version.
  const groups = []
  const byKey = new Map()
  rules.forEach((r) => {
    const key = groupKey(r)
    if (!byKey.has(key)) { byKey.set(key, { key, versions: [] }); groups.push(byKey.get(key)) }
    byKey.get(key).versions.push(r)
  })
  groups.forEach((g) => {
    g.current = effectiveVersion(g.versions, today)
    g.head = g.current ?? g.versions[0] // nothing in effect yet: show the newest (scheduled) version
    g.scheduled = g.versions.filter((v) => versionState(v, g.current, today) === 'scheduled')
  })

  const q = query.trim().toLowerCase()
  const visible = groups.filter(({ head }) => (!severity || head.severity === severity)
    && (!scope || (scope === '*' ? head.productCode == null : head.productCode === scope))
    && (!q || [head.ruleCode, head.description, head.expression].some((v) => v.toLowerCase().includes(q))))
  const scopes = [...new Set(rules.map((r) => r.productCode).filter(Boolean))]
  const toggle = (key) => setExpanded((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n })
  const open = (next) => { setNotice(null); setEditing(next) }

  const onSaved = (saved, message) => {
    setEditing(null)
    setNotice(message)
    setExpanded((s) => new Set(s).add(groupKey(saved)))
    catalogue.reload()
  }

  return (
    <>
      <PageHeader title="Policy rules" subtitle="Checks run in every credit assessment. A failed rule is a deviation to approve or a hard reject."
        actions={canAdd && (
          <Button icon={Plus} disabled={!catalogue.data} onClick={() => open('new')}>New rule</Button>)} />

      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}

      <Card bodyClassName="p-0">
        <div className="flex flex-wrap gap-3 border-b border-brand-border p-4">
          <div className="relative w-full max-w-md">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-dim" />
            <input className="se-input pl-9" placeholder="Search code, description or condition" value={query}
              onChange={(e) => setQuery(e.target.value)} aria-label="Search rules" />
          </div>
          <select className="se-input w-auto" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Applies to">
            <option value="">All scopes</option>
            <option value="*">All-products rules</option>
            {scopes.map((c) => <option key={c} value={c}>{productName(c)}</option>)}
          </select>
          <select className="se-input w-auto" value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="On fail">
            <option value="">Any outcome</option>
            <option value="DEVIATION">Deviation</option>
            <option value="HARD_REJECT">Hard reject</option>
          </select>
        </div>

        {catalogue.error && <div className="p-4"><Alert error={catalogue.error} /></div>}
        {catalogue.loading ? <Loader /> : visible.length ? (
          <div className="overflow-x-auto">
            <table className="se-table w-full">
              <thead className="bg-brand-bg/60">
                <tr><th className="w-8"><span className="sr-only">History</span></th><th>Rule</th><th>Applies to</th>
                  <th>Condition (passes when true)</th><th>On fail</th><th>Version</th>
                  {canAdd && <th><span className="sr-only">Actions</span></th>}</tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {visible.map((g) => {
                  const { head } = g
                  const isOpen = expanded.has(g.key)
                  return (
                    <Fragment key={g.key}>
                      <tr>
                        <td>
                          {g.versions.length > 1 && (
                            <button type="button" onClick={() => toggle(g.key)} aria-expanded={isOpen}
                              aria-label={`${isOpen ? 'Hide' : 'Show'} versions of ${head.ruleCode}`}
                              className="grid h-7 w-7 place-items-center rounded-md text-brand-dim hover:bg-brand-bg">
                              {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                          )}
                        </td>
                        <td className="min-w-[200px] whitespace-normal">
                          <div className="font-semibold">{head.ruleCode}</div>
                          <div className="text-[11.5px] text-brand-dim">{head.description}</div>
                        </td>
                        <td className="whitespace-normal">{head.productCode ? productName(head.productCode) : 'All products'}</td>
                        <td className="min-w-[180px] whitespace-normal"><code className="break-words rounded bg-brand-bg px-1.5 py-0.5 text-[12px] [box-decoration-break:clone]">{head.expression}</code></td>
                        <td><Outcome rule={head} /></td>
                        <td>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">v{head.version}</span>
                            <StateBadge state={versionState(head, g.current, today)} />
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-brand-dim">from {formatDate(head.effectiveFrom)}</div>
                          {g.current && g.scheduled.length > 0 && (
                            <div className="mt-1 text-[11.5px] text-brand-blue">
                              v{g.scheduled[0].version} from {formatDate(g.scheduled[0].effectiveFrom)}
                            </div>
                          )}
                        </td>
                        {canAdd && (
                          <td className="whitespace-nowrap text-right">
                            <Button size="sm" variant="ghost" icon={CopyPlus} onClick={() => open(g.versions[0])}>New version</Button>
                          </td>
                        )}
                      </tr>
                      {isOpen && g.versions.map((v) => (
                        <tr key={v.id} className="bg-brand-bg/40 text-[12.5px]">
                          <td />
                          <td className="whitespace-normal pl-6 text-brand-slate">{v.description}</td>
                          <td />
                          <td className="whitespace-normal"><code className="break-words rounded bg-white px-1.5 py-0.5 text-[12px] [box-decoration-break:clone]">{v.expression}</code></td>
                          <td><Outcome rule={v} /></td>
                          <td>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">v{v.version}</span>
                              <StateBadge state={versionState(v, g.current, today)} />
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-brand-dim">from {formatDate(v.effectiveFrom)}</div>
                          </td>
                          {canAdd && <td />}
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : !catalogue.error && (
          <EmptyState title={rules.length ? 'No rules match' : 'No policy rules yet'}>
            {rules.length ? 'Try a different search or filter.' : canAdd && 'Add the first rule.'}
          </EmptyState>
        )}
      </Card>

      {editing && (
        <RuleVersionModal key={editing === 'new' ? 'new' : editing.id} base={editing === 'new' ? null : editing}
          products={products} reasons={reasons} variables={variables}
          onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </>
  )
}

export default PolicyRuleListPage
