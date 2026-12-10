import { api } from '../../../../services/apiClient'

/**
 * Scorecards. Versions are immutable: a change is always a NEW version (POST), and DELETE deactivates a version.
 * Writes are maker-checker (type SCORECARD); the version number is given when the request is approved.
 */
const base = '/admin/scorecards'

/** [{ id, code, version, productCode, effectiveFrom, active, description, paramCount }] */
export const listScorecards = () => api.get(base)
/** { id, version, active, scorecard: { code, productCode, effectiveFrom, description, params: [{ paramCode, weight, bands }], grades } } */
export const getScorecard = (id) => api.get(`${base}/${id}`)
export const requestNewVersion = (scorecard, reason) => api.post(base, { scorecard, reason })
export const requestDeactivateScorecard = (id, reason) => api.delete(`${base}/${id}`, { reason })

export const CONFIG_TYPE = 'SCORECARD'

/** Values the scoring service supplies (ScorecardValidator.SUPPORTED_PARAMS). BUREAU_SCORE can be missing (no hit). */
export const PARAMS = [
  { code: 'BUREAU_SCORE', label: 'Bureau score', nullable: true },
  { code: 'AGE', label: 'Age (years)' },
  { code: 'FOIR_PCT', label: 'FOIR (%)' },
  { code: 'MAX_DPD_12M', label: 'Max DPD in last 12 months' },
  { code: 'ENQUIRIES_6M', label: 'Bureau enquiries in last 6 months' },
]
export const paramLabel = (code) => PARAMS.find((p) => p.code === code)?.label ?? code
export const DECISIONS = [
  { code: 'NORMAL', label: 'Normal' },
  { code: 'RISK_PREMIUM', label: 'Risk premium' },
  { code: 'AUTO_REJECT', label: 'Auto reject' },
]
export const decisionLabel = (code) => DECISIONS.find((d) => d.code === code)?.label ?? code

const CODE = /^[A-Z][A-Z0-9_]{2,29}$/
const GRADE = /^[A-Z]{1,2}$/
const LIMITS = { params: 10, bands: 30, grades: 10, label: 40, description: 200, bandValue: 99999999, premium: 99.999999 }
const decimals = (v) => (String(v).split('.')[1] ?? '').length
const num = (v) => (v === '' || v == null ? null : Number(v))

/** Group key of a scorecard: its code and scope ('*' = default for every product). */
export const groupKey = (s) => `${s.code}|${s.productCode ?? '*'}`

/**
 * Same checks as the backend ScorecardValidator (SCD-101..106) plus the effective-date rules (SCD-108), on the
 * form's string values, so problems show before sending. Returns a list of messages (empty = valid).
 */
export function scorecardProblems(form, { today, latestFrom } = {}) {
  const out = []
  if (!CODE.test(form.code ?? '')) out.push('Code: 3 to 30 characters, capital letters, digits and underscore, starting with a letter')
  if (!form.effectiveFrom) out.push('Effective from is required')
  else {
    if (today && form.effectiveFrom < today) out.push(`Effective from cannot be before today (${today})`)
    if (latestFrom && form.effectiveFrom <= latestFrom) out.push(`Effective from must be after the latest version's start (${latestFrom})`)
  }
  if ((form.description ?? '').length > LIMITS.description) out.push('Description is at most 200 characters')

  const params = form.params ?? []
  if (!params.length || params.length > LIMITS.params) out.push(`A scorecard needs 1 to ${LIMITS.params} parameters`)
  const seen = new Set()
  let total = 0
  for (const p of params) {
    const name = paramLabel(p.paramCode) || 'A parameter'
    if (!p.paramCode) { out.push('Choose every parameter'); continue }
    if (seen.has(p.paramCode)) out.push(`${name} is listed twice`)
    seen.add(p.paramCode)
    const w = Number(p.weight)
    if (!Number.isInteger(w) || w < 1 || w > 100) out.push(`${name}: weight must be a whole number from 1 to 100`)
    total += Number.isFinite(w) ? w : 0
    out.push(...bandProblems(p, name))
  }
  if (params.length && total !== 100) out.push(`Weights must add up to 100 (now ${total})`)

  const grades = form.grades ?? []
  if (!grades.length || grades.length > LIMITS.grades) out.push(`A scorecard needs 1 to ${LIMITS.grades} grades`)
  const codes = new Set()
  const mins = new Set()
  for (const g of grades) {
    if (!GRADE.test(g.grade ?? '') || codes.has(g.grade)) out.push('Each grade is 1 or 2 capital letters, used once')
    codes.add(g.grade)
    if (!g.decision) out.push(`Grade ${g.grade || '?'}: choose a decision`)
    const m = num(g.minScore)
    if (m == null || m < 0 || m > 100 || decimals(g.minScore) > 2 || mins.has(m)) {
      out.push(`Grade ${g.grade || '?'}: min score 0 to 100 (2 decimals), different per grade`)
    }
    mins.add(m)
    const r = num(g.roiPremium)
    if (r == null || r < 0 || r > LIMITS.premium || decimals(g.roiPremium) > 6) out.push(`Grade ${g.grade || '?'}: ROI premium 0 or more (6 decimals)`)
  }
  if (grades.length && !mins.has(0)) out.push('One grade must start at min score 0, or low totals would have no grade')
  return [...new Set(out)]
}

function bandProblems(p, name) {
  const out = []
  const bands = p.bands ?? []
  if (!bands.length || bands.length > LIMITS.bands) return [`${name} needs 1 to ${LIMITS.bands} bands`]
  const nullable = PARAMS.find((x) => x.code === p.paramCode)?.nullable
  const missing = bands.filter((b) => b.forMissing).length
  if (missing > 1) out.push(`${name}: only one band for a missing value`)
  if (nullable && missing === 0) out.push(`${name} needs a band for a missing value (no bureau hit)`)
  for (const b of bands) {
    const pts = Number(b.points)
    if (b.points === '' || !Number.isInteger(pts) || pts < 0 || pts > 100) out.push(`${name}: band points must be whole numbers 0 to 100`)
    if (!b.label?.trim() || b.label.length > LIMITS.label) out.push(`${name}: every band needs a label (up to ${LIMITS.label} characters)`)
  }
  const ranges = bands.filter((b) => !b.forMissing).map((b) => ({ ...b, f: num(b.from), t: num(b.to) }))
  if (!ranges.length) return [...out, `${name} needs at least one value band`]
  if (ranges.some((b) => b.f == null)) return [...out, `${name}: every value band needs a 'from'`]
  if (ranges.some((b) => decimals(b.from) > 4 || (b.to !== '' && decimals(b.to) > 4)
    || Math.abs(b.f) > LIMITS.bandValue || (b.t != null && Math.abs(b.t) > LIMITS.bandValue))) out.push(`${name}: band limits are numbers with at most 4 decimals`)
  ranges.sort((a, b) => a.f - b.f)
  ranges.forEach((b, i) => {
    const last = i === ranges.length - 1
    if (b.t == null && !last) out.push(`${name}: only the highest band can have no upper limit`)
    if (b.t != null && b.t <= b.f) out.push(`${name}: 'to' must be above 'from' (${b.label || 'band'})`)
    if (last && b.t != null) out.push(`${name}: leave 'to' empty on the highest band, or high values would not score`)
    if (!last && b.t != null && b.t !== ranges[i + 1].f) out.push(`${name}: bands must follow each other without gap or overlap (${b.label || 'band'})`)
  })
  return out
}

/** Form values (strings) from a stored scorecard spec. */
export const toForm = (s) => ({
  code: s.code,
  productCode: s.productCode ?? '',
  effectiveFrom: '',
  description: s.description ?? '',
  params: s.params.map((p) => ({
    paramCode: p.paramCode,
    weight: String(p.weight),
    bands: p.bands.map((b) => ({ from: b.from == null ? '' : String(b.from), to: b.to == null ? '' : String(b.to),
      forMissing: b.forMissing, points: String(b.points), label: b.label ?? '' })),
  })),
  grades: s.grades.map((g) => ({ grade: g.grade, minScore: String(g.minScore), decision: g.decision, roiPremium: String(g.roiPremium) })),
})

/** API spec from form values. */
export const toSpec = (f) => ({
  code: f.code,
  productCode: f.productCode || null,
  effectiveFrom: f.effectiveFrom,
  description: f.description.trim() || null,
  params: f.params.map((p) => ({
    paramCode: p.paramCode,
    weight: Number(p.weight),
    bands: p.bands.map((b) => ({ from: b.forMissing ? null : num(b.from), to: b.forMissing ? null : num(b.to),
      forMissing: Boolean(b.forMissing), points: Number(b.points), label: b.label.trim() })),
  })),
  grades: f.grades.map((g) => ({ grade: g.grade, minScore: Number(g.minScore), decision: g.decision, roiPremium: Number(g.roiPremium) })),
})

export const EMPTY_BAND = { from: '', to: '', forMissing: false, points: '', label: '' }
export const EMPTY_FORM = {
  code: '', productCode: '', effectiveFrom: '', description: '',
  params: [{ paramCode: '', weight: '100', bands: [{ ...EMPTY_BAND, from: '0' }] }],
  grades: [{ grade: 'A', minScore: '0', decision: 'NORMAL', roiPremium: '0' }],
}

/** The day after an ISO date. */
export const nextDay = (iso) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
