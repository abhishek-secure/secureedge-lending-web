/** Display formatting. Amounts arrive as numbers from the API (2 decimals); dates as ISO strings. */
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export const formatInr = (value, { decimals = true } = {}) =>
  value === null || value === undefined || value === '' ? '—' : (decimals ? inr : inr0).format(Number(value))

/** Timestamps are stored in UTC and shown in IST (Blueprint 7.4 rule 2). */
export const formatDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '—'

export const formatDate = (isoDate) =>
  isoDate ? new Date(isoDate + 'T00:00:00').toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—'

export const formatDuration = (seconds) => {
  if (seconds === null || seconds === undefined) return '—'
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)}h`
  return `${(seconds / 86400).toFixed(1)}d`
}

export const humanize = (code) =>
  code ? code.toLowerCase().replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase()) : '—'
