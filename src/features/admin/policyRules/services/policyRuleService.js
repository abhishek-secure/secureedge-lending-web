import { api } from '../../../../services/apiClient'

/**
 * Credit policy rules (Blueprint 9.1). Rules are never edited: a change is a new version. Every function
 * returns the envelope's `data`.
 */
const base = '/admin/policy-rules'

/** { rules: RuleView[], variables: string[] }. Rules sorted by code, then product, newest version first. */
export const getPolicyCatalogue = () => api.get(base)
/** Adds the next version of a rule (or version 1 of a new rule). `productCode` null = all products. */
export const addRuleVersion = (body) => api.post(base, body)

export const SEVERITIES = [
  { code: 'DEVIATION', label: 'Deviation (needs approval)' },
  { code: 'HARD_REJECT', label: 'Hard reject' },
]
export const LEVELS = [
  { code: '1', label: 'Level 1' },
  { code: '2', label: 'Level 2' },
  { code: '3', label: 'Level 3 (most senior)' },
]

/**
 * Plain-language text for an invalid condition (RUL-103). The backend returns the expression parser's
 * own message (e.g. "EL1041E: After parsing a valid expression, there is still more data..."); this maps
 * the common ones. Returns null for any other error. `near` is the part of the condition where the
 * parser stopped, when the message says where.
 */
export function describeConditionError(error) {
  if (error?.code !== 'RUL-103') return null
  const raw = error.message ?? ''
  const at = /Expression \[([\s\S]*)\] @(\d+)/.exec(raw)
  const near = at ? at[1].slice(Number(at[2])).trim().slice(0, 40) : null
  const quoted = /'([^']+)'/.exec(raw)?.[1]

  let message = 'The condition is not valid. Check the variable names and operators.'
  if (/EL1008E|cannot be found/.test(raw)) {
    message = quoted ? `"${quoted}" is not a known variable. Pick one from the list below.` : 'The condition uses an unknown variable. Pick one from the list below.'
  } else if (/EL1041E|still more data/.test(raw)) {
    message = 'Two parts of the condition are not joined. Put "and" or "or" between them.'
  } else if (/ran out of input|EL1044E/.test(raw)) {
    message = 'The condition ends too early. Something is missing at the end.'
  } else if (/Not allowed in a rule expression: '='/.test(raw)) {
    message = 'Use "==" to check if two values are equal ("=" is not allowed).'
  } else if (/Not allowed in a rule expression: '['"']'/.test(raw)) {
    message = 'Text in quotes is not allowed. Use variables, numbers, true, false or null.'
  } else if (/Not allowed in a rule expression/.test(raw)) {
    message = quoted ? `"${quoted}" is not allowed in a condition.` : 'The condition uses something that is not allowed.'
  } else if (/Method calls are not allowed/.test(raw)) {
    message = 'Functions cannot be used in a condition. Use variables, numbers and operators only.'
  } else if (/empty or too long/.test(raw)) {
    message = 'The condition is empty or longer than 500 characters.'
  } else if (/did not produce true\/false|EL1001E|convert/i.test(raw)) {
    message = 'The condition must be a true / false check, e.g. bureauScore >= 700.'
  } else if (/EL1042E|EL1043E|EL1045E|EL1046E|unexpected|Unexpected/.test(raw)) {
    message = 'An operator or value is missing or in the wrong place.'
  }
  return { message, near }
}

/** Rules with the same code and product scope form one rule; its versions are its history. */
export const groupKey = (r) => `${r.ruleCode}|${r.productCode ?? ''}`

/**
 * Version the backend uses on `onDate` (RulesService.evaluate): highest version that is active and has
 * started. Returns undefined when none has started yet.
 */
export const effectiveVersion = (versions, onDate) =>
  versions.filter((v) => v.active && v.effectiveFrom <= onDate).sort((a, b) => b.version - a.version)[0]

/** Where a version stands on `onDate`, relative to the version in effect. */
export const versionState = (v, current, onDate) => {
  if (current && v.id === current.id) return 'current'
  if (!v.active) return 'inactive'
  if (v.effectiveFrom > onDate) return 'scheduled'
  return 'replaced'
}
