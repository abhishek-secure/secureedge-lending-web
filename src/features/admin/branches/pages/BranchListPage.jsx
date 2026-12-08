import { Building2, Pencil, Search } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { invalidateMaster } from '../../../los/applications/services/referenceDataService'
import BranchFormModal from '../components/BranchFormModal'
import { listBranches, typeLabel } from '../services/branchAdminService'

const TYPE_ORDER = { HO: 0, RO: 1, BRANCH: 2 }
const TYPE_STYLE = {
  HO: 'bg-brand-redSoft text-brand-redDark',
  RO: 'bg-brand-blueSoft text-brand-blue',
  BRANCH: 'bg-brand-bg text-brand-slate',
}

/** Rows in hierarchy order (HO, its ROs with their branches, then branches directly under the HO), with depth. */
function hierarchy(branches) {
  const ids = new Set(branches.map((b) => b.id))
  const sort = (list) => [...list].sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.code.localeCompare(b.code))
  const children = (id) => sort(branches.filter((b) => b.parentId === id))
  const rows = []
  const visit = (b, depth) => {
    rows.push({ b, depth })
    children(b.id).forEach((c) => visit(c, depth + 1))
  }
  // Roots: no parent, or a parent missing from the list (shown at the top level rather than hidden).
  sort(branches.filter((b) => b.parentId == null || !ids.has(b.parentId))).forEach((b) => visit(b, 0))
  return rows
}

/** Branch hierarchy: HO -> regional offices -> branches. The hierarchy drives every user's data scope. */
function BranchListPage() {
  const { can } = useAuth()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null) // null | 'new' | BranchDto
  const [notice, setNotice] = useState(null)
  const list = useAsync(() => listBranches(), [])
  const canManage = can('ADMIN_MASTERS:MANAGE')

  const branches = list.data ?? []
  const byId = (id) => branches.find((b) => b.id === id)
  const q = query.trim().toLowerCase()
  const rows = q
    ? branches.filter((b) => [b.code, b.name, b.ifsc].some((v) => v?.toLowerCase().includes(q))).map((b) => ({ b, depth: 0 }))
    : hierarchy(branches)
  const showStatus = branches.some((b) => 'active' in b)

  const onSaved = (_saved, message) => {
    setEditing(null)
    setNotice(message)
    invalidateMaster('branches')
    list.reload()
  }

  return (
    <>
      <PageHeader title="Branches" subtitle="Head office, regional offices and branches. A user sees data for their branch and the branches under it."
        actions={canManage && (
          <Button icon={Building2} disabled={!list.data} onClick={() => { setNotice(null); setEditing('new') }}>New branch</Button>)} />

      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}

      <Card bodyClassName="p-0">
        <div className="border-b border-brand-border p-4">
          <div className="relative max-w-md">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-dim" />
            <input className="se-input pl-9" placeholder="Search by code, name or IFSC" value={query}
              onChange={(e) => setQuery(e.target.value)} aria-label="Search branches" />
          </div>
        </div>

        {list.error && <div className="p-4"><Alert error={list.error} /></div>}
        {list.loading ? <Loader /> : rows.length ? (
          <div className="overflow-x-auto">
            <table className="se-table w-full">
              <thead className="bg-brand-bg/60">
                <tr><th>Code</th><th>Name</th><th>Type</th><th>Parent</th><th>IFSC</th>
                  {showStatus && <th>Status</th>}
                  {canManage && <th><span className="sr-only">Actions</span></th>}</tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {rows.map(({ b, depth }) => {
                  const parent = byId(b.parentId)
                  return (
                    <tr key={b.id} className={b.active === false ? 'opacity-60' : ''}>
                      <td className="font-semibold">
                        <span style={{ paddingLeft: depth * 20 }} className="inline-flex items-center gap-1.5">
                          {depth > 0 && <span className="text-brand-dim" aria-hidden="true">└</span>}{b.code}
                        </span>
                      </td>
                      <td>{b.name}</td>
                      <td><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${TYPE_STYLE[b.type] ?? TYPE_STYLE.BRANCH}`}>{typeLabel(b.type)}</span></td>
                      <td>{parent ? parent.code : b.parentId ?? '—'}</td>
                      <td>{b.ifsc ?? '—'}</td>
                      {showStatus && (
                        <td>{b.active
                          ? <span className="rounded-full bg-brand-greenSoft px-2.5 py-0.5 text-[11.5px] font-bold text-brand-green">Active</span>
                          : <span className="rounded-full bg-brand-bg px-2.5 py-0.5 text-[11.5px] font-bold text-brand-slate">Inactive</span>}</td>
                      )}
                      {canManage && (
                        <td className="text-right">
                          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => { setNotice(null); setEditing(b) }}>Edit</Button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : !list.error && (
          <EmptyState title={q ? 'No branches match' : 'No branches yet'}>{q ? 'Try a different search.' : canManage && 'Create the head office first.'}</EmptyState>
        )}
      </Card>

      {editing && (
        <BranchFormModal key={editing === 'new' ? 'new' : editing.id} branch={editing === 'new' ? null : editing}
          branches={branches} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </>
  )
}

export default BranchListPage
