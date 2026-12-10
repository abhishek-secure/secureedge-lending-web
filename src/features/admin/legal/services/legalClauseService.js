import { api } from '../../../../services/apiClient'

/**
 * The bank's legal clauses printed in the loan agreement and DP note. Writes are maker-checker
 * (type LEGAL_CLAUSE): PENDING until another admin approves in Config approvals.
 */
const base = '/admin/legal-clauses'
const one = (documentType, language, clauseNo) => `${base}/${documentType}/${language}/${clauseNo}`

/** [{ documentType, language, clauseNo, title, body, legalRef, active }] */
export const listClauses = (documentType) => api.get(base, { documentType: documentType || undefined })
export const getClause = (documentType, language, clauseNo) => api.get(one(documentType, language, clauseNo))
/** Adds or rewords. body: { title (3-150), body (20-4000), legalRef (3-60), reason (5-300) } */
export const requestUpsertClause = (documentType, language, clauseNo, body) => api.put(one(documentType, language, clauseNo), body)
export const requestWithdrawClause = (documentType, language, clauseNo, reason) =>
  api.delete(one(documentType, language, clauseNo), { reason })

export const CONFIG_TYPE = 'LEGAL_CLAUSE'
/** The legal master is English only (LGL-102). */
export const LANGUAGE = 'en'
/** Agreement clauses 1-6 are printed from the sanction, so bank clauses start at 7 (LGL-103). */
export const DOCUMENTS = [
  { code: 'LOAN_AGREEMENT', label: 'Loan agreement', minClause: 7 },
  { code: 'DP_NOTE', label: 'DP note', minClause: 1 },
]
export const clauseKey = (c) => `${c.documentType}/${c.language}/${c.clauseNo}`
export const isPlaceholder = (c) => /^PLACEHOLDER/i.test(c.body ?? '')
