import { Navigate, useLocation } from 'react-router-dom'
import EmptyState from '../../components/ui/EmptyState'
import { useAuth } from '../../context/AuthContext'

/** Route guard: login required, optional permission check, forced password change. */
function RequireAuth({ children, anyOf }) {
  const { isAuthenticated, user, can } = useAuth()
  const location = useLocation()
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (user?.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />
  if (anyOf && !can(...anyOf)) return <EmptyState title="You do not have access to this page">Ask your administrator if you need it.</EmptyState>
  return children
}

export default RequireAuth
