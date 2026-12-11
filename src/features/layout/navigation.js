import { BarChart3, Bot, Building2, Calculator, CalendarCheck, CalendarClock, ClipboardCheck, Contact, FilePlus2, FileSearch, FolderKanban, Gauge, Headset, Inbox, LayoutDashboard, ListChecks, MapPin, MessagesSquare, Network, Package, Percent, PieChart, Receipt, RefreshCcw, Scale, ScrollText, UserCog, Users, Wallet } from 'lucide-react'

/**
 * Sidebar menu. `anyOf` lists permissions; an item shows if the user has at least one.
 */
export const NAVIGATION = [
  {
    section: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/tasks', label: 'My tasks', icon: Inbox },
    ],
  },
  {
    section: 'Loan Origination',
    items: [
      { to: '/los/applications', label: 'Applications', icon: FolderKanban,
        anyOf: ['LOS_APPLICATION:VIEW', 'LOS_APPLICATION:VIEW_BRANCH'] },
      { to: '/los/applications/new', label: 'New Application', icon: FilePlus2, anyOf: ['LOS_APPLICATION:CREATE'] },
      { to: '/customers', label: 'Customers', icon: Contact, anyOf: ['CUSTOMER:VIEW'] },
    ],
  },
  {
    section: 'Loan Management',
    items: [
      { to: '/lms/loans', label: 'Loan accounts', icon: Wallet, anyOf: ['LMS_LOAN:VIEW'] },
      { to: '/lms/collections/my', label: 'My collection cases', icon: Headset, anyOf: ['LMS_COLLECTION:WORK'] },
      { to: '/lms/collections', label: 'Collections', icon: Users, anyOf: ['LMS_COLLECTION:MANAGE'], end: true },
      { to: '/lms/asset-quality', label: 'Asset quality', icon: PieChart, anyOf: ['LMS_PORTFOLIO:VIEW'] },
      { to: '/lms/nach', label: 'NACH responses', icon: RefreshCcw, anyOf: ['LMS_NACH:RESPONSE'] },
      { to: '/admin/eod', label: 'End of day', icon: CalendarClock, anyOf: ['BATCH:EOD_RUN'] },
    ],
  },
  {
    section: 'Reports',
    items: [
      { to: '/reports', label: 'Reports', icon: BarChart3, end: true, anyOf: ['REPORT:MIS', 'REPORT:REGULATORY', 'AUDIT:VIEW'] },
      { to: '/reports/month-end', label: 'Month-end & returns', icon: CalendarCheck, anyOf: ['REPORT:MIS', 'REPORT:REGULATORY'] },
    ],
  },
  {
    section: 'Administration',
    items: [
      { to: '/admin/users', label: 'Users', icon: UserCog, anyOf: ['ADMIN_USER:VIEW'] },
      { to: '/admin/branches', label: 'Branches', icon: Building2, anyOf: ['ADMIN_MASTERS:MANAGE', 'ADMIN_USER:VIEW'] },
      { to: '/admin/pincode-ifsc', label: 'Pincode & IFSC', icon: MapPin, anyOf: ['ADMIN_MASTERS:MANAGE'] },
      { to: '/admin/products', label: 'Products', icon: Package, anyOf: ['ADMIN_PRODUCT:VIEW'] },
      { to: '/admin/benchmark-rates', label: 'Benchmark rates', icon: Percent, anyOf: ['ADMIN_BENCHMARK:VIEW'] },
      { to: '/admin/charge-types', label: 'Charge types', icon: Receipt, anyOf: ['ADMIN_PRODUCT:VIEW'] },
      { to: '/admin/document-checklist', label: 'Document checklist', icon: ListChecks, anyOf: ['ADMIN_PRODUCT:VIEW'] },
      { to: '/admin/policy-rules', label: 'Policy rules', icon: ScrollText, anyOf: ['ADMIN_POLICY:VIEW'] },
      { to: '/admin/scorecards', label: 'Scorecards', icon: Gauge, anyOf: ['ADMIN_POLICY:VIEW'] },
      { to: '/admin/delegation-matrix', label: 'Delegation matrix', icon: Network, anyOf: ['ADMIN_POLICY:VIEW'] },
      { to: '/admin/legal-clauses', label: 'Legal clauses', icon: Scale, anyOf: ['ADMIN_LEGAL:VIEW'] },
      { to: '/admin/config-changes', label: 'Config approvals', icon: ClipboardCheck, anyOf: ['ADMIN_CONFIG:VIEW'] },
      { to: '/admin/audit', label: 'Audit trail', icon: FileSearch, anyOf: ['AUDIT:VIEW'] },
      { to: '/admin/ai', label: 'AI settings', icon: Bot, anyOf: ['AI_CONFIG:VIEW'] },
      { to: '/admin/communication', label: 'Communication', icon: MessagesSquare, anyOf: ['COMMUNICATION:CONFIG'] },
    ],
  },
  {
    section: 'Tools',
    items: [{ to: '/tools/emi-calculator', label: 'EMI Calculator', icon: Calculator }],
  },
]
