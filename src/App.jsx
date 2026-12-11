import { Navigate, Route, Routes } from 'react-router-dom'
import EmptyState from './components/ui/EmptyState'
import ChangePasswordPage from './features/auth/pages/ChangePasswordPage'
import LoginPage from './features/auth/pages/LoginPage'
import DashboardPage from './features/dashboard/pages/DashboardPage'
import AppLayout from './features/layout/AppLayout'
import RequireAuth from './features/layout/RequireAuth'
import ApplicationDetailPage from './features/los/applications/pages/ApplicationDetailPage'
import ApplicationListPage from './features/los/applications/pages/ApplicationListPage'
import NewApplicationPage from './features/los/applications/pages/NewApplicationPage'
import EmiCalculatorPage from './features/tools/pages/EmiCalculatorPage'
import MyTasksPage from './features/tasks/pages/MyTasksPage'
import LoanListPage from './features/lms/pages/LoanListPage'
import LoanDetailPage from './features/lms/pages/LoanDetailPage'
import EodPage from './features/eod/EodPage'
import NachResponsesPage from './features/lms/pages/NachResponsesPage'
import AssetQualityPage from './features/lms/pages/AssetQualityPage'
import CaseListPage from './features/collections/CaseListPage'
import ReportsPage from './features/reports/ReportsPage'
import MonthEndPage from './features/reports/MonthEndPage'
import AiSettingsPage from './features/ai/AiSettingsPage'
import CommunicationSettingsPage from './features/communication/CommunicationSettingsPage'
import CaseDetailPage from './features/collections/CaseDetailPage'
import UserListPage from './features/admin/users/pages/UserListPage'
import BranchListPage from './features/admin/branches/pages/BranchListPage'
import ProductListPage from './features/admin/products/pages/ProductListPage'
import PolicyRuleListPage from './features/admin/policyRules/pages/PolicyRuleListPage'
import AuditTrailPage from './features/admin/audit/pages/AuditTrailPage'
import ChargeTypesPage from './features/admin/charges/pages/ChargeTypesPage'
import ChecklistPage from './features/admin/checklist/pages/ChecklistPage'
import ScorecardPage from './features/admin/scorecards/pages/ScorecardPage'
import LegalClausesPage from './features/admin/legal/pages/LegalClausesPage'
import BenchmarkRatesPage from './features/admin/benchmarks/pages/BenchmarkRatesPage'
import GeoMastersPage from './features/admin/geo/pages/GeoMastersPage'
import ConfigChangesPage from './features/admin/configChanges/pages/ConfigChangesPage'
import DelegationMatrixPage from './features/admin/delegation/pages/DelegationMatrixPage'
import CustomerSearchPage from './features/customers/pages/CustomerSearchPage'
import CustomerDetailPage from './features/customers/pages/CustomerDetailPage'

const LOS_VIEW = ['LOS_APPLICATION:VIEW', 'LOS_APPLICATION:VIEW_BRANCH']

/**
 * All routes. Feature folders own their pages; add new modules (LMS, admin) as new route groups.
 * Permission checks here only hide screens - the API enforces every permission.
 */
function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<RequireAuth><ChangePasswordPage /></RequireAuth>} />
      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<DashboardPage />} />
        <Route path="los/applications" element={<RequireAuth anyOf={LOS_VIEW}><ApplicationListPage /></RequireAuth>} />
        <Route path="los/applications/new" element={<RequireAuth anyOf={['LOS_APPLICATION:CREATE']}><NewApplicationPage /></RequireAuth>} />
        <Route path="los/applications/:id" element={<RequireAuth anyOf={LOS_VIEW}><ApplicationDetailPage /></RequireAuth>} />
        <Route path="customers" element={<RequireAuth anyOf={['CUSTOMER:VIEW']}><CustomerSearchPage /></RequireAuth>} />
        <Route path="customers/:id" element={<RequireAuth anyOf={['CUSTOMER:VIEW']}><CustomerDetailPage /></RequireAuth>} />
        <Route path="tasks" element={<MyTasksPage />} />
        <Route path="lms/loans" element={<LoanListPage />} />
        <Route path="lms/loans/:id" element={<LoanDetailPage />} />
        <Route path="lms/nach" element={<NachResponsesPage />} />
        <Route path="lms/asset-quality" element={<AssetQualityPage />} />
        <Route path="lms/collections" element={<CaseListPage mode="all" />} />
        <Route path="lms/collections/my" element={<CaseListPage mode="mine" />} />
        <Route path="lms/collections/cases/:id" element={<CaseDetailPage />} />
        <Route path="admin/eod" element={<EodPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="reports/month-end" element={<RequireAuth anyOf={['REPORT:MIS', 'REPORT:REGULATORY']}><MonthEndPage /></RequireAuth>} />
        <Route path="admin/users" element={<RequireAuth anyOf={['ADMIN_USER:VIEW']}><UserListPage /></RequireAuth>} />
        <Route path="admin/branches" element={<RequireAuth anyOf={['ADMIN_MASTERS:MANAGE', 'ADMIN_USER:VIEW']}><BranchListPage /></RequireAuth>} />
        <Route path="admin/products" element={<RequireAuth anyOf={['ADMIN_PRODUCT:VIEW']}><ProductListPage /></RequireAuth>} />
        <Route path="admin/policy-rules" element={<RequireAuth anyOf={['ADMIN_POLICY:VIEW']}><PolicyRuleListPage /></RequireAuth>} />
        <Route path="admin/document-checklist" element={<RequireAuth anyOf={['ADMIN_PRODUCT:VIEW']}><ChecklistPage /></RequireAuth>} />
        <Route path="admin/charge-types" element={<RequireAuth anyOf={['ADMIN_PRODUCT:VIEW']}><ChargeTypesPage /></RequireAuth>} />
        <Route path="admin/scorecards" element={<RequireAuth anyOf={['ADMIN_POLICY:VIEW']}><ScorecardPage /></RequireAuth>} />
        <Route path="admin/legal-clauses" element={<RequireAuth anyOf={['ADMIN_LEGAL:VIEW']}><LegalClausesPage /></RequireAuth>} />
        <Route path="admin/benchmark-rates" element={<RequireAuth anyOf={['ADMIN_BENCHMARK:VIEW']}><BenchmarkRatesPage /></RequireAuth>} />
        <Route path="admin/pincode-ifsc" element={<RequireAuth anyOf={['ADMIN_MASTERS:MANAGE']}><GeoMastersPage /></RequireAuth>} />
        <Route path="admin/delegation-matrix" element={<RequireAuth anyOf={['ADMIN_POLICY:VIEW']}><DelegationMatrixPage /></RequireAuth>} />
        <Route path="admin/config-changes" element={<RequireAuth anyOf={['ADMIN_CONFIG:VIEW']}><ConfigChangesPage /></RequireAuth>} />
        <Route path="admin/audit" element={<RequireAuth anyOf={['AUDIT:VIEW']}><AuditTrailPage /></RequireAuth>} />
        <Route path="admin/ai" element={<AiSettingsPage />} />
        <Route path="admin/communication" element={<CommunicationSettingsPage />} />
        <Route path="tools/emi-calculator" element={<EmiCalculatorPage />} />
        <Route path="*" element={<EmptyState title="Page not found" />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
