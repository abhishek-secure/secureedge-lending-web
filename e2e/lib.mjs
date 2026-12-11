// Address added for backend LOS-114 (primary applicant's current address required at submit).
// Shared helpers for the browser suites: API setup through the LOS stages (dev seed users).
export const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const pick = (n) => Array.from({ length: n }, () => L[Math.floor(Math.random() * 26)]).join('')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
export const pan = (digits) => `${pick(5)}${digits}${pick(1)}`

// One login per user per test run: the proxy limits logins to 10/min per IP (burst 5).
const tokens = new Map()
export async function token(request, user) {
  if (!tokens.has(user)) {
    const r = await request.post(`${BASE}/api/v1/auth/login`, { data: { username: user, password: 'Secure@123' } })
    const body = await r.json()
    if (!body.data?.accessToken) throw new Error(`login ${user} failed: ${r.status()} ${JSON.stringify(body).slice(0, 120)}`)
    tokens.set(user, { Authorization: `Bearer ${body.data.accessToken}` })
  }
  return tokens.get(user)
}

const api = (p) => `${BASE}/api/v1/los/applications${p}`
const json = async (r) => (await r).json()

/** Capture -> KYC -> documents -> credit assessment -> UNDERWRITING. PAN digits drive the mocks. */
export async function toUnderwriting(request, { name, digits, amount = 300000, tenure = 36, income = 80000, dob = '1987-07-07' }) {
  const maker = await token(request, 'maker')
  const analyst = await token(request, 'analyst')
  const id = (await json(request.post(api(''), { headers: maker, data: {
    channel: 'BRANCH', productCode: 'PL_SALARIED', branchCode: 'PAT001', requestedAmount: amount, tenureMonths: tenure,
    purpose: 'MEDICAL', primaryApplicant: { address: { line1: '12 Gandhi Maidan Road', pincode: '800001' }, name, dob, pan: pan(digits), mobile: '9833344455', employmentType: 'SALARIED', monthlyIncome: income } } }))).data.applicationId
  await request.post(api(`/${id}/submit`), { headers: maker })
  const primary = (await json(request.get(api(`/${id}`), { headers: maker }))).data.applicants[0].id
  for (let i = 0; i < 40; i++) {
    const k = (await json(request.get(api(`/${id}/kyc`), { headers: maker }))).data
    if (k.applicants[0].checks.find((c) => c.checkType === 'PAN').state === 'PASSED') break
    await new Promise((r) => setTimeout(r, 150))
  }
  await request.post(api(`/${id}/kyc/PENNY_DROP`), { headers: maker, data: { applicantId: primary, accountNumber: '50100012345678', ifsc: 'SBIN0001234' } })
  await request.post(api(`/${id}/kyc/complete`), { headers: analyst })
  const docs = (await json(request.get(api(`/${id}/documents`), { headers: maker }))).data
  for (const item of docs.applicants[0].items.filter((x) => x.mandatory)) {
    await request.post(api(`/${id}/documents`), { headers: maker, multipart: {
      file: { name: 'd.pdf', mimeType: 'application/pdf', buffer: PDF }, applicantId: String(primary), docType: item.docType } })
  }
  for (const item of (await json(request.get(api(`/${id}/documents`), { headers: analyst }))).data.applicants[0].items) {
    for (const d of item.documents) await request.post(api(`/${id}/documents/${d.id}/verify`), { headers: analyst, data: { decision: 'VERIFIED' } })
  }
  await request.post(api(`/${id}/documents/complete`), { headers: analyst })
  await request.post(api(`/${id}/credit/consents`), { headers: maker, data: { applicantId: primary, mode: 'OTP' } })
  await request.post(api(`/${id}/bureau-pull`), { headers: analyst, data: { applicantId: primary } })
  await request.post(api(`/${id}/eligibility`), { headers: analyst })
  const done = await json(request.post(api(`/${id}/credit/complete`), { headers: analyst }))
  if (done.data?.status !== 'UNDERWRITING') throw new Error('setup failed: ' + JSON.stringify(done).slice(0, 200))
  return id
}

export async function signIn(page, user) {
  await page.goto(`${BASE}/login`)
  await page.getByPlaceholder('e.g. maker').fill(user)
  await page.getByPlaceholder('••••••••').fill('Secure@123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
}

export async function signOut(page) {
  await page.getByRole('button', { name: /^User menu for/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
}

/** UNDERWRITING -> policy check, justify deviations, appraisal, submit (analyst) -> sanction (bm) via the API. */
export async function toSanctioned(request, id, { amount = 300000, tenure = 36, roi = 11.5, conditions = [] } = {}) {
  const analyst = await token(request, 'analyst')
  const bm = await token(request, 'bm')
  const uw = (await json(request.post(api(`/${id}/policy-check`), { headers: analyst }))).data
  for (const d of uw.deviations.filter((x) => x.status === 'PENDING')) {
    await request.post(api(`/${id}/deviations/${d.id}/justification`), { headers: analyst, data: { justification: 'Mitigated by stable income and low FOIR' } })
  }
  await request.post(api(`/${id}/appraisal`), { headers: analyst, data: { recommendation: 'APPROVE', recommendedAmount: amount,
    recommendedTenure: tenure, notes: 'Salaried applicant, income verified, repayment capacity adequate.' } })
  await request.post(api(`/${id}/underwriting/submit`), { headers: analyst })
  const r = await json(request.post(api(`/${id}/decision`), { headers: bm, data: { action: 'APPROVE', amount, roi, tenure, conditions } }))
  if (r.data?.result !== 'SANCTIONED') throw new Error('sanction failed: ' + JSON.stringify(r).slice(0, 200))
}

/** SANCTIONED -> KFS (dev SMS OTP) -> eSign (mock ASP) -> mandate -> ready for disbursal (ops), via the API. */
export async function toReadyForDisbursal(request, id, mobile = '9833344455') {
  const maker = await token(request, 'maker')
  const ops = await token(request, 'ops')
  for (let i = 0; i < 40; i++) {
    if ((await json(request.get(api(`/${id}/kfs`), { headers: maker }))).data.kfs) break
    await new Promise((r) => setTimeout(r, 300))
  }
  await request.post(api(`/${id}/kfs/shown`), { headers: maker })
  await request.post(api(`/${id}/kfs/otp`), { headers: maker })
  const sms = (await json(request.get(`${BASE}/api/v1/dev/sms/last?mobile=${mobile}`, { headers: maker }))).data.text
  await request.post(api(`/${id}/kfs/accept`), { headers: maker, data: { otp: /is (\d{6})/.exec(sms)[1] } })
  const txn = (await json(request.post(api(`/${id}/esign/initiate`), { headers: maker }))).data.transactionId
  const body = JSON.stringify({ transactionId: txn, status: 'SUCCESS', signedPdfBase64: Buffer.from('%PDF-1.4\n%%EOF').toString('base64') })
  const sig = (await json(request.post(`${BASE}/api/v1/dev/esign/sign-callback`, { headers: { ...maker, 'Content-Type': 'text/plain' }, data: body }))).data.signature
  await request.post(`${BASE}/api/v1/los/esign/callback`, { headers: { 'X-Signature': sig, 'Content-Type': 'application/json' }, data: body })
  await request.post(api(`/${id}/mandate`), { headers: maker, data: { type: 'ENACH' } })
  const r = await json(request.post(api(`/${id}/ready-for-disbursal`), { headers: ops }))
  if (r.data?.applicationStatus !== 'READY_FOR_DISBURSAL') throw new Error('ready failed: ' + JSON.stringify(r).slice(0, 200))
}
