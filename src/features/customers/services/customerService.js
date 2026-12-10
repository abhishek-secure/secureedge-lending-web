import { api } from '../../../services/apiClient'
import { searchLoans } from '../../lms/lmsService'
import { getApplication, searchApplications } from '../../los/applications/services/applicationService'

/**
 * Customer lookup (Blueprint 9.1). Search is by exact PAN or mobile and uses POST so PII stays out of
 * URLs and logs. Responses carry masked PAN / mobile / email only.
 */
export const searchCustomers = ({ pan, mobile }) => api.post('/customers/search', { pan: pan || null, mobile: mobile || null })
export const getCustomer = (id) => api.get(`/customers/${id}`)

export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
export const MOBILE_PATTERN = /^[6-9][0-9]{9}$/

/** Most applications checked one by one for a customer (each check is one API call). */
const MAX_CANDIDATES = 20

/**
 * Applications where this customer is the primary applicant. The API cannot filter by customer, so:
 * search by the customer's name, keep exact name matches, then open each and keep those whose
 * applicants include this customer id. Co-applicant applications are not found (search is by primary
 * applicant name). Results follow the user's branch data scope.
 */
export async function findCustomerApplications(customer) {
  const name = customer.name.trim().toLowerCase()
  const page = await searchApplications({ q: customer.name, size: 100 })
  const candidates = page.content.filter((a) => a.applicantName?.trim().toLowerCase() === name)
  const checked = candidates.slice(0, MAX_CANDIDATES)
  const details = await Promise.allSettled(checked.map((a) => getApplication(a.id)))
  const applications = checked.filter((a, i) => details[i].status === 'fulfilled'
    && details[i].value.applicants?.some((ap) => ap.customerId === customer.id))
  return {
    applications,
    partial: candidates.length > MAX_CANDIDATES || page.totalElements > page.content.length,
  }
}

/** Loan accounts created from these applications and booked to this customer. */
export async function findCustomerLoans(customer, applications) {
  const pages = await Promise.allSettled(applications.map((a) => searchLoans({ applicationId: a.id, size: 10 })))
  return pages.flatMap((p) => (p.status === 'fulfilled' ? p.value.content : []))
    .filter((l) => l.customerId === customer.id)
}
