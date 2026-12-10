import { api } from '../../../../services/apiClient'
import { effectiveVersions } from '../../../admin/products/services/productAdminService'

/** Dropdown data. Cached for the browser session because masters change rarely. */
const cache = new Map()
const cached = (key, loader) => {
  if (!cache.has(key)) cache.set(key, loader().catch((e) => { cache.delete(key); throw e }))
  return cache.get(key)
}

const toOptions = (items) => items.map((i) => ({ code: i.code, label: i.label, id: i.id }))

export const getMaster = (type) => cached(`m:${type}`, () => api.get(`/masters/${type}`).then(toOptions))
/** Drop a cached master after an admin changes it, so dropdowns load the new list. */
export const invalidateMaster = (type) => cache.delete(`m:${type}`)
/** Products for the application form: one entry per code, the version in effect today. */
export const getProducts = () => cached('products', () => api.get('/admin/products').then((list) => effectiveVersions(list)))
export const invalidateProducts = () => cache.delete('products')

export const PINCODE_PATTERN = /^[1-9][0-9]{5}$/
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/
/** Pincode master entry: city / state, serviceable, negative area. 404 when not in the master. */
export const lookupPincode = (pincode) => api.get(`/masters/pincodes/${pincode}`)
/** IFSC master entry: bank and branch. 404 when not in the master. */
export const lookupIfsc = (ifsc) => api.get(`/masters/ifsc/${ifsc}`)
