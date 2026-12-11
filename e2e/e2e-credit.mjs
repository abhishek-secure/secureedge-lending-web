// Credit assessment browser test (LOS stage 4) with the mock bureau.
// Usage: BASE_URL=... node e2e/e2e-credit.mjs   (dev seed users; creates test data)
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const pick = (n) => Array.from({ length: n }, () => L[Math.floor(Math.random() * 26)]).join('')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

async function token(request, user) {
  const r = await request.post(`${BASE}/api/v1/auth/login`, { data: { username: user, password: 'Secure@123' } })
  return { Authorization: `Bearer ${(await r.json()).data.accessToken}` }
}

/** Capture -> KYC -> documents -> CREDIT_ASSESSMENT through the API (PAN digits 4321: score 721, 1 loan EMI 7000). */
async function toCreditAssessment(request) {
  const maker = await token(request, 'maker')
  const analyst = await token(request, 'analyst')
  const api = (p) => `${BASE}/api/v1/los/applications${p}`
  const id = (await (await request.post(api(''), { headers: maker, data: {
    channel: 'BRANCH', productCode: 'PL_SALARIED', branchCode: 'PAT001', requestedAmount: 300000, tenureMonths: 36,
    purpose: 'MEDICAL', primaryApplicant: { address: { line1: '12 Gandhi Maidan Road', pincode: '800001' }, name: 'Sunita Rao', dob: '1987-07-07', pan: `${pick(5)}4321${pick(1)}`,
      mobile: '9833344455', employmentType: 'SALARIED', monthlyIncome: 80000 } } })).json()).data.applicationId
  await request.post(api(`/${id}/submit`), { headers: maker })
  const primary = (await (await request.get(api(`/${id}`), { headers: maker })).json()).data.applicants[0].id
  for (let i = 0; i < 40; i++) {
    const k = (await (await request.get(api(`/${id}/kyc`), { headers: maker })).json()).data
    if (k.applicants[0].checks.find((c) => c.checkType === 'PAN').state === 'PASSED') break
    await new Promise((r) => setTimeout(r, 150))
  }
  await request.post(api(`/${id}/kyc/PENNY_DROP`), { headers: maker, data: { applicantId: primary, accountNumber: '50100012345678', ifsc: 'SBIN0001234' } })
  await request.post(api(`/${id}/kyc/complete`), { headers: analyst })
  const docs = (await (await request.get(api(`/${id}/documents`), { headers: maker })).json()).data
  for (const item of docs.applicants[0].items.filter((x) => x.mandatory)) {
    await request.post(api(`/${id}/documents`), { headers: maker, multipart: {
      file: { name: 'd.pdf', mimeType: 'application/pdf', buffer: PDF }, applicantId: String(primary), docType: item.docType } })
  }
  const uploaded = (await (await request.get(api(`/${id}/documents`), { headers: analyst })).json()).data
  for (const item of uploaded.applicants[0].items) {
    for (const d of item.documents) await request.post(api(`/${id}/documents/${d.id}/verify`), { headers: analyst, data: { decision: 'VERIFIED' } })
  }
  const done = await (await request.post(api(`/${id}/documents/complete`), { headers: analyst })).json()
  if (done.data?.applicationStatus !== 'CREDIT_ASSESSMENT') throw new Error('setup failed: ' + JSON.stringify(done).slice(0, 200))
  return id
}

async function signIn(page, user) {
  await page.goto(`${BASE}/login`)
  await page.getByPlaceholder('e.g. maker').fill(user)
  await page.getByPlaceholder('••••••••').fill('Secure@123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
}

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1200 } })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const id = await toCreditAssessment(ctx.request)
  await signIn(page, 'analyst')
  await page.goto(`${BASE}/los/applications/${id}`)
  const primary = page.getByTestId('credit-applicant-PRIMARY')
  await primary.waitFor()
  ok('blockers explain what is missing', (await page.getByTestId('credit-blockers').textContent()).includes('Bureau report needed for Sunita Rao'))
  ok('no pull without consent', (await primary.getByRole('button', { name: 'Pull bureau' }).count()) === 0)

  await primary.getByRole('button', { name: 'Record consent' }).click()
  await page.locator('#f-consentRef').fill('OTP-77812')
  await page.getByRole('dialog').getByRole('button', { name: 'Record consent' }).click()
  await primary.getByText('Consent: OTP').waitFor()
  ok('consent recorded', true)

  await primary.getByRole('button', { name: 'Pull bureau' }).click()
  await primary.getByTestId('bureau-score').getByText('721').waitFor()
  ok('bureau score 721 shown with summary', (await primary.textContent()).includes('1 active loans'))

  await page.getByRole('button', { name: 'Run eligibility & scorecard' }).click()
  await page.getByTestId('score-grade').waitFor()
  ok('grade A with total 86.00', (await page.getByTestId('score-grade').textContent()).includes('86.00 · Grade A'))
  ok('eligible ₹3,00,000 limited by requested', (await page.getByTestId('eligible-amount').textContent()).includes('3,00,000')
    && (await page.getByTestId('credit-result').textContent()).includes('Requested'))
  ok('FOIR 21.12% shown', (await page.getByTestId('credit-result').textContent()).includes('21.12%'))
  await page.screenshot({ path: `${SHOTS}/15-credit-assessed.png`, fullPage: true })

  await page.getByRole('button', { name: 'Exclude' }).click()
  const dlg = page.getByRole('dialog')
  ok('exclude needs a reason', await dlg.getByRole('button', { name: 'Save' }).isDisabled())
  await dlg.locator('#f-reasonText').fill('Loan foreclosed 25-Nov, NOC seen')
  await dlg.getByRole('button', { name: 'Save' }).click()
  await page.getByText('Inputs changed after the last assessment').waitFor()
  ok('stale warning; send blocked', (await page.getByRole('button', { name: 'Send to underwriting' }).count()) === 0)
  await page.getByRole('button', { name: 'Re-run assessment' }).click()
  await page.getByRole('button', { name: 'Send to underwriting' }).waitFor()
  ok('re-run clears stale state; FOIR drops to 12.37%', (await page.getByTestId('credit-result').textContent()).includes('12.37%'))

  await page.getByRole('button', { name: 'Send to underwriting' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send' }).click()
  await page.getByText('Sent to underwriting.').waitFor()
  ok('status Underwriting', await page.locator('h1').getByText('Underwriting', { exact: true }).isVisible())
  await page.getByText(/Read-only: the application is underwriting/).first().waitFor()
  ok('credit panel read-only after hand-off', (await page.getByRole('button', { name: /Re-run|Pull bureau|Exclude/ }).count()) === 0)
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-credit-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
