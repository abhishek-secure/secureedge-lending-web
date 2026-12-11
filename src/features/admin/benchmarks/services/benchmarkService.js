import { api } from '../../../../services/apiClient'

/**
 * External benchmark rates (REPO, T-bill, MCLR ...) that floating-rate loans reset against:
 * new ROI = APPROVED benchmark rate in force on the business date + the loan's spread.
 * Own maker-checker (not Config approvals): admin enters (PENDING), accounts approves or rejects,
 * and the maker can never decide their own rate (BMR-103).
 */
const base = '/admin/benchmark-rates'

/** The API returns raw table rows (snake_case); normalised here to the shape the screens use. */
const toDate = (v) => (v === null || v === undefined ? null
  : typeof v === 'number' ? new Date(v).toISOString().slice(0, 10) : String(v).slice(0, 10))
const toRate = (row) => ({
  id: row.id,
  benchmark: row.benchmark,
  rate: Number(row.rate),
  effectiveFrom: toDate(row.effective_from ?? row.effectiveFrom),
  remarks: row.remarks ?? null,
  status: row.status,
  createdBy: row.created_by ?? row.createdBy ?? null,
  createdAt: row.created_at ?? row.createdAt ?? null,
  decidedBy: row.approved_by ?? row.approvedBy ?? null,
  decidedAt: row.approved_at ?? row.approvedAt ?? null,
})

export const listRates = (benchmark) => api.get(base, { benchmark: benchmark || undefined }).then((rows) => rows.map(toRate))
/** body: { benchmark, rate, effectiveFrom (yyyy-mm-dd), remarks } -> the new PENDING rate */
export const createRate = (body) => api.post(base, body).then(toRate)
/** action: APPROVE | REJECT (no remarks in the API) */
export const decideRate = (id, action) => api.post(`${base}/${id}/decision`, { action }).then(toRate)

/** Same rules as the backend request: code [A-Z0-9_]{2,30}; rate > 0 and <= 30 (BMR-101), at most 6 decimals. */
export const CODE_PATTERN = /^[A-Z0-9_]{2,30}$/
export const RATE_MAX = 30
export const RATE_PATTERN = /^\d{1,2}(\.\d{1,6})?$/
export const REMARKS_MAX = 300
export const COMMON_BENCHMARKS = ['REPO', 'MCLR_1Y', 'TBILL_91D', 'TBILL_182D', 'TBILL_364D']

export const STATUS_STYLE = {
  PENDING: 'bg-brand-amberSoft text-[#B7791F]',
  APPROVED: 'bg-brand-greenSoft text-brand-green',
  REJECTED: 'bg-brand-bg text-brand-slate',
}
export const STATUS_LABEL = { PENDING: 'Pending approval', APPROVED: 'Approved', REJECTED: 'Rejected' }

export const formatRate = (r) => (r === null || r === undefined ? '—'
  : `${Number(r).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}%`)

/** Local calendar date as yyyy-mm-dd. */
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Per benchmark: the APPROVED rate in force on `onDate` (latest effective_from <= date, ties by id,
 * as the backend picks it), the next approved upcoming rate, and pending requests.
 */
export const summarise = (rates, onDate) => {
  const by = new Map()
  for (const r of rates) {
    if (!by.has(r.benchmark)) by.set(r.benchmark, { benchmark: r.benchmark, current: null, upcoming: null, pending: 0 })
    const s = by.get(r.benchmark)
    if (r.status === 'PENDING') s.pending += 1
    if (r.status !== 'APPROVED') continue
    if (r.effectiveFrom <= onDate) {
      if (!s.current || r.effectiveFrom > s.current.effectiveFrom || (r.effectiveFrom === s.current.effectiveFrom && r.id > s.current.id)) s.current = r
    } else if (!s.upcoming || r.effectiveFrom < s.upcoming.effectiveFrom) s.upcoming = r
  }
  return [...by.values()].sort((a, b) => a.benchmark.localeCompare(b.benchmark))
}
