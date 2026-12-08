import { Pencil, Search, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import Pagination from '../../../../components/ui/Pagination'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime, humanize } from '../../../../services/format'
import { getMaster } from '../../../los/applications/services/referenceDataService'
import UserFormModal from '../components/UserFormModal'
import { getRoles, listUsers } from '../services/userAdminService'

function StatusBadge({ status, locked }) {
  const cls = locked ? 'bg-brand-orangeSoft text-brand-orange'
    : status === 'ACTIVE' ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-bg text-brand-slate'
  return <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${cls}`}>{locked ? 'Locked' : humanize(status)}</span>
}

/** Staff users: search, create, edit roles / branch / status, unlock. Search and page live in the URL. */
function UserListPage() {
  const { can, user: me } = useAuth()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? 0)
  const [query, setQuery] = useState(q)
  const [editing, setEditing] = useState(null) // null | 'new' | UserView
  const [notice, setNotice] = useState(null)

  const users = useAsync(() => listUsers({ q, page }), [q, page])
  const refs = useAsync(() => Promise.all([getRoles(), getMaster('branches')]), [])
  const [roles, branches] = refs.data ?? [[], []]
  const roleName = (code) => roles.find((r) => r.code === code)?.name ?? humanize(code)
  const branch = (id) => branches.find((b) => b.id === id)

  const go = (next) => setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== 0)))
  const canCreate = can('ADMIN_USER:CREATE')
  const canUpdate = can('ADMIN_USER:UPDATE')

  const onSaved = (_saved, message) => {
    setEditing(null)
    setNotice(message)
    users.reload()
  }

  return (
    <>
      <PageHeader title="Users" subtitle="Staff who can sign in, their branch and roles"
        actions={canCreate && (
          <Button icon={UserPlus} disabled={!refs.data} onClick={() => { setNotice(null); setEditing('new') }}>New user</Button>)} />

      <div className="mb-4 space-y-3">
        {notice && <Alert tone="success">{notice}</Alert>}
        <Alert error={refs.error} />
      </div>

      <Card bodyClassName="p-0">
        <div className="border-b border-brand-border p-4">
          <form className="relative max-w-md" onSubmit={(e) => { e.preventDefault(); go({ q: query.trim() }) }}>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-dim" />
            <input className="se-input pl-9" placeholder="Search by username or name" value={query}
              onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
          </form>
        </div>

        {users.error && <div className="p-4"><Alert error={users.error} /></div>}
        {users.loading ? <Loader /> : users.data?.content?.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="se-table w-full">
                <thead className="bg-brand-bg/60">
                  <tr><th>Username</th><th>Name</th><th>Branch</th><th>Roles</th><th>Status</th><th>Last login</th>
                    {canUpdate && <th><span className="sr-only">Actions</span></th>}</tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {users.data.content.map((u) => {
                    const b = branch(u.branchId)
                    return (
                      <tr key={u.id}>
                        <td className="font-semibold">{u.username}{u.id === me?.id && <span className="ml-1.5 text-[11px] font-medium text-brand-dim">(you)</span>}</td>
                        <td>{u.fullName}</td>
                        <td>{b ? `${b.code} · ${b.label}` : u.branchId}</td>
                        <td className="!whitespace-normal">{u.roles.map(roleName).join(', ')}</td>
                        <td><StatusBadge status={u.status} locked={u.locked} /></td>
                        <td>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</td>
                        {canUpdate && (
                          <td className="text-right">
                            <Button size="sm" variant="ghost" icon={Pencil} disabled={!refs.data}
                              onClick={() => { setNotice(null); setEditing(u) }}>Edit</Button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...users.data} onChange={(p) => go({ q, page: p })} />
          </>
        ) : !users.error && (
          <EmptyState title="No users found">{q ? 'Try a different search.' : canCreate && 'Create the first user.'}</EmptyState>
        )}
      </Card>

      {editing && (
        <UserFormModal key={editing === 'new' ? 'new' : editing.id} user={editing === 'new' ? null : editing}
          isSelf={editing !== 'new' && editing.id === me?.id} roles={roles} branches={branches}
          onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </>
  )
}

export default UserListPage
