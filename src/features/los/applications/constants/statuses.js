/** Labels and badge colours for ApplicationStatus (Blueprint 4.2). */
export const STATUS_META = {
  DRAFT: { label: 'Draft', tone: 'gray' },
  SUBMITTED: { label: 'Submitted', tone: 'blue' },
  KYC_PENDING: { label: 'KYC Pending', tone: 'amber' },
  KYC_VERIFIED: { label: 'KYC Verified', tone: 'blue' },
  DOCS_PENDING: { label: 'Docs Pending', tone: 'amber' },
  CREDIT_ASSESSMENT: { label: 'Credit Assessment', tone: 'blue' },
  UNDERWRITING: { label: 'Underwriting', tone: 'blue' },
  DEVIATION_APPROVAL: { label: 'Deviation Approval', tone: 'orange' },
  PENDING_SANCTION: { label: 'Pending Sanction', tone: 'orange' },
  QUERY_RAISED: { label: 'Query Raised', tone: 'orange' },
  SANCTIONED: { label: 'Sanctioned', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
  CUSTOMER_ACCEPTED: { label: 'Customer Accepted', tone: 'green' },
  DOCUMENTATION: { label: 'Documentation', tone: 'blue' },
  PRE_DISBURSAL_CHECK: { label: 'Pre-disbursal Check', tone: 'blue' },
  READY_FOR_DISBURSAL: { label: 'Ready for Disbursal', tone: 'green' },
  DISBURSED: { label: 'Disbursed', tone: 'green' },
  CANCELLED: { label: 'Cancelled', tone: 'gray' },
  EXPIRED: { label: 'Expired', tone: 'gray' },
}

export const STATUS_FILTERS = ['DRAFT', 'KYC_PENDING', 'DOCS_PENDING', 'CREDIT_ASSESSMENT', 'UNDERWRITING',
  'PENDING_SANCTION', 'SANCTIONED', 'REJECTED', 'CANCELLED']
