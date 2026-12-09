import { api } from '../../../../services/apiClient'

/**
 * Loan product versions (Blueprint 9.1). A product is identified by `code`; each version has its own
 * `effectiveFrom`. Every function returns the envelope's `data`.
 */
const base = '/admin/products'

/** All versions, sorted by code then newest effectiveFrom first. */
export const listProducts = () => api.get(base)
export const createProduct = (body) => api.post(base, body)
export const updateProduct = (id, body) => api.put(`${base}/${id}`, body)

export const CATEGORIES = ['PERSONAL', 'HOME', 'GOLD', 'KCC', 'MSME', 'VEHICLE'].map((code) => ({
  code, label: { PERSONAL: 'Personal', HOME: 'Home', GOLD: 'Gold', KCC: 'Kisan credit card', MSME: 'MSME', VEHICLE: 'Vehicle' }[code],
}))
export const INTEREST_TYPES = [{ code: 'FIXED', label: 'Fixed' }, { code: 'FLOATING', label: 'Floating' }]
export const INTEREST_METHODS = [{ code: 'REDUCING', label: 'Reducing balance' }, { code: 'FLAT', label: 'Flat' }]
export const EMI_ROUNDINGS = [
  { code: 'NEAREST_RUPEE', label: 'Nearest rupee' },
  { code: 'UP_RUPEE', label: 'Round up to the rupee' },
  { code: 'NONE', label: 'No rounding' },
]

/** Local date as yyyy-mm-dd (same format as the API's LocalDate). */
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Version used for new applications on `onDate`; same rule as the backend's LoanProductRepository.findEffective. */
export const isEffective = (p, onDate = todayIso()) =>
  p.active && p.effectiveFrom <= onDate && (p.effectiveTo == null || p.effectiveTo >= onDate)

/** One version per code: the one in effect on `onDate`. Products with no version in effect are left out. */
export const effectiveVersions = (products, onDate = todayIso()) => {
  const byCode = new Map()
  products.filter((p) => isEffective(p, onDate)).forEach((p) => {
    const current = byCode.get(p.code)
    if (!current || p.effectiveFrom > current.effectiveFrom) byCode.set(p.code, p)
  })
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name))
}
