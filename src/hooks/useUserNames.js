import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { listUsers } from '../features/admin/users/services/userAdminService'

/**
 * Display names for APIs that return only user ids (maker / checker). Names load only for users with
 * ADMIN_USER:VIEW; others see "User #id". The signed-in user is always "You".
 */
export function useUserNames() {
  const { user, can } = useAuth()
  const canList = can('ADMIN_USER:VIEW')
  const [names, setNames] = useState({})

  useEffect(() => {
    if (!canList) return
    listUsers({ size: 100 }).then((page) => setNames(Object.fromEntries(page.content.map((u) => [u.id, u.fullName])))).catch(() => {})
  }, [canList])

  return (id) => (id === null || id === undefined ? '—' : id === user?.id ? 'You' : names[id] ?? `User #${id}`)
}
