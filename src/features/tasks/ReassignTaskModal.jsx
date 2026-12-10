import { useEffect, useState } from 'react'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { listUsers } from '../admin/users/services/userAdminService'
import { reassignTask, roleLabel } from './taskService'

/**
 * Supervisor: give a task to another user holding its role. The server checks role, branch coverage and
 * approver level (TSK-106). The user list needs ADMIN_USER:VIEW; without it the user id is typed.
 */
function ReassignTaskModal({ task, onClose, onDone }) {
  const { can } = useAuth()
  const canListUsers = can('ADMIN_USER:VIEW')
  const [users, setUsers] = useState(null)
  const [userId, setUserId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!task || !canListUsers) return
    setUsers(null)
    listUsers({ size: 100 })
      .then((page) => setUsers(page.content.filter((u) => u.status === 'ACTIVE' && u.roles.includes(task.assignedRole)
        && u.id !== task.assignedUser)))
      .catch(() => setUsers([]))
  }, [task, canListUsers])

  const close = () => { setUserId(''); setReason(''); setError(null); onClose() }
  const reasonOk = reason.trim().length >= 5
  const save = async () => {
    setBusy(true); setError(null)
    try {
      await reassignTask(task.id, Number(userId), reason.trim())
      const name = users?.find((u) => u.id === Number(userId))?.fullName ?? `user #${userId}`
      close()
      onDone(`${task.reference} reassigned to ${name}.`)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error?.fieldErrors?.() ?? {}
  return (
    <Modal open={Boolean(task)} title={`Reassign ${task?.reference ?? ''}`} onClose={close} busy={busy}
      footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!userId || !reasonOk} onClick={save}>Reassign</Button></>}>
      {task && (
        <div className="space-y-4">
          <p className="text-[12.5px] text-brand-slate">
            The new user must hold the <b>{roleLabel(task.assignedRole)}</b> role, cover the case&apos;s branch and be at the required approver level.
          </p>
          {canListUsers ? (
            users === null ? <p className="text-[12.5px] text-brand-dim">Loading users…</p> : (
              <FormField label="Assign to" name="userId" as="select" required value={userId} onChange={(e) => setUserId(e.target.value)}
                placeholder={users.length ? 'Select user' : 'No other active user holds this role'} error={fe.userId}
                options={users.map((u) => ({ code: String(u.id), label: `${u.fullName} (${u.username})` }))} />
            )
          ) : (
            <FormField label="User ID" name="userId" required inputMode="numeric" value={userId} error={fe.userId}
              onChange={(e) => setUserId(e.target.value.replace(/\D/g, ''))}
              hint="Your role cannot list users; ask the admin for the user's ID" />
          )}
          <FormField label="Reason" name="reason" required error={fe.reason}
            hint={`${reason.trim().length}/300 · at least 5 characters`}>
            <textarea id="f-reason" className="se-input h-auto py-2" rows={3} maxLength={300} value={reason}
              onChange={(e) => setReason(e.target.value)} placeholder="e.g. Analyst on leave, moving to a colleague" />
          </FormField>
          {error && !error.errors.length && <Alert error={error} />}
        </div>
      )}
    </Modal>
  )
}

export default ReassignTaskModal
