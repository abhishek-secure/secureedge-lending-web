import { api } from '../../services/apiClient'

/** Work inbox and role task queue (claim / release / reassign). Every function returns the envelope's `data`. */
const base = '/tasks'

/** Open tasks of my roles that nobody else has claimed. */
export const myTasks = () => api.get(`${base}/my`)
/** Queue of one role. `assigned`: ALL | UNASSIGNED | MINE. Another role's queue needs TASK:VIEW_ALL. */
export const roleQueue = (role, assigned = 'ALL') => api.get(`${base}/queue`, { role, assigned })
/** Take a task (atomic: if two people click, the second gets TSK-103 / 409). */
export const claimTask = (id) => api.post(`${base}/${id}/claim`)
/** Put a claimed task back in the queue (the assignee, or a supervisor). */
export const releaseTask = (id) => api.post(`${base}/${id}/release`)
/** Supervisor: give the task to another user holding its role. Reason 5-300 characters. */
export const reassignTask = (id, userId, reason) => api.post(`${base}/${id}/reassign`, { userId, reason })

export const ASSIGNED_FILTERS = [
  { code: 'ALL', label: 'All open' },
  { code: 'UNASSIGNED', label: 'Unassigned' },
  { code: 'MINE', label: 'Claimed by me' },
]

/** Roles that receive tasks (labels from sec_role). */
export const TASK_ROLES = [
  { code: 'BRANCH_OFFICER', label: 'Branch Officer' },
  { code: 'CREDIT_ANALYST', label: 'Credit Analyst' },
  { code: 'SANCTIONING_AUTHORITY', label: 'Sanctioning Authority' },
  { code: 'OPERATIONS', label: 'Operations' },
  { code: 'ACCOUNTS', label: 'Accounts / Finance' },
  { code: 'COLLECTION_MANAGER', label: 'Collection Manager' },
  { code: 'COLLECTION_AGENT', label: 'Collection Agent' },
  { code: 'BC_AGENT', label: 'Business Correspondent' },
]
export const roleLabel = (code) => TASK_ROLES.find((r) => r.code === code)?.label ?? code

/** Screen that opens a task's case, by entity type. Null when there is no screen for it. */
export function taskLink(t) {
  switch (t.entityType) {
    case 'LOS_APPLICATION': return `/los/applications/${t.entityId}`
    case 'LMS_COLLECTION': return `/lms/collections/cases/${t.entityId}`
    case 'LMS_LOAN':
    case 'LMS_LOAN_CALLBACK':
    case 'LMS_LOAN_DISPUTE':
    case 'LMS_LOAN_REFUND': return `/lms/loans/${t.entityId}`
    default: return null
  }
}
