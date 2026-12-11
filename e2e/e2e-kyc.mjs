// KYC stage browser test (LOS stage 2) against the mock Verify Edge adapter.
// Usage: BASE_URL=https://uat.example node e2e/e2e-kyc.mjs   (dev seed users; creates test data)
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const pick = (n) => Array.from({ length: n }, () => L[Math.floor(Math.random() * 26)]).join('')

/** Setup through the API: maker creates and submits an application. */
async function createSubmitted(request) {
  const login = await request.post(`${BASE}/api/v1/auth/login`, { data: { username: 'maker', password: 'Secure@123' } })
  const token = (await login.json()).data.accessToken
  const headers = { Authorization: `Bearer ${token}` }
  const created = await request.post(`${BASE}/api/v1/los/applications`, { headers, data: {
    channel: 'BRANCH', productCode: 'PL_SALARIED', branchCode: 'PAT001', requestedAmount: 250000, tenureMonths: 24,
    purpose: 'EDUCATION', primaryApplicant: { address: { line1: '12 Gandhi Maidan Road', pincode: '800001' }, name: 'Kavita Sharma', dob: '1988-11-02', pan: `${pick(5)}4567${pick(1)}`,
      mobile: '9811122233', employmentType: 'SALARIED', monthlyIncome: 72000 } } })
  const id = (await created.json()).data.applicationId
  await request.post(`${BASE}/api/v1/los/applications/${id}/submit`, { headers })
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
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1000 } })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const id = await createSubmitted(ctx.request)
  const url = `${BASE}/los/applications/${id}`

  // --- maker (creator) ---
  await signIn(page, 'maker')
  await page.goto(url)
  const pan = page.getByTestId('kyc-PRIMARY-PAN')
  await pan.getByText('Passed').waitFor({ timeout: 15000 })
  ok('automatic PAN check shows Passed', true)
  ok('PAN row shows name at source + score', /KAVITA SHARMA.*match 100\/100/.test(await pan.textContent()))
  ok('Complete KYC not offered yet', (await page.getByRole('button', { name: 'Complete KYC' }).count()) === 0)

  const pd = page.getByTestId('kyc-PRIMARY-PENNY_DROP')
  await pd.getByRole('button', { name: 'Run' }).click()
  await page.locator('#f-accountNumber').fill('3021004501111')
  await page.locator('#f-ifsc').fill('sbin0001234')
  ok('IFSC upper-cased as typed', (await page.locator('#f-ifsc').inputValue()) === 'SBIN0001234')
  await page.getByRole('button', { name: 'Run check' }).click()
  await pd.getByText('Needs review').waitFor()
  ok('penny drop partial name -> Needs review', true)
  ok('account shown masked only', (await pd.textContent()).includes('XXXXXXXXX1111') && !(await page.content()).includes('3021004501111'))
  ok('maker-checker: creator gets no Review button', (await pd.getByRole('button', { name: 'Review' }).count()) === 0)

  await page.getByTestId('kyc-PRIMARY-UPI_NAME').getByRole('button', { name: 'Run' }).click()
  await page.getByTestId('kyc-PRIMARY-UPI_NAME').getByText('Passed').waitFor()
  ok('optional UPI name check runs inline', true)
  await page.screenshot({ path: `${SHOTS}/10-kyc-maker.png`, fullPage: true })

  // --- analyst (checker) ---
  await page.getByRole('button', { name: /^User menu for/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
  await signIn(page, 'analyst')
  await page.goto(url)
  await pd.getByRole('button', { name: 'Review' }).click()
  const dlg = page.getByRole('dialog')
  ok('review shows source name and score', /K SHARMA[\s\S]*\d+ \/ 100/.test(await dlg.textContent()))
  ok('accept disabled without remarks', await dlg.getByRole('button', { name: 'Accept result' }).isDisabled())
  await dlg.locator('#f-remarks').fill('Cancelled cheque shows full name KAVITA SHARMA')
  await page.screenshot({ path: `${SHOTS}/11-kyc-review.png` })
  await dlg.getByRole('button', { name: 'Accept result' }).click()
  await pd.getByText('Passed').waitFor()
  ok('accepted -> Passed with checker name', (await pd.textContent()).includes('Accepted by Amit Credit Analyst'))

  await page.getByRole('button', { name: 'Complete KYC' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Complete KYC' }).click()
  await page.getByText('KYC completed. The application moved to document collection.').waitFor()
  // exact match on the status badge (the KYC panel text also says "docs pending")
  await page.locator('h1').getByText('Docs Pending', { exact: true }).waitFor({ timeout: 5000 })
  ok('application header status now Docs Pending', true)
  await page.getByText(/Read-only: the application is docs pending/).waitFor({ timeout: 5000 })
  ok('KYC panel read-only after stage (no run/review buttons)',
    (await page.getByRole('button', { name: /^(Run|Re-run|Review)$/ }).count()) === 0)
  ok('history shows KYC verified by analyst', /KYC Verified[\s\S]*Amit Credit Analyst/.test(await page.locator('ol').textContent()))
  await page.screenshot({ path: `${SHOTS}/12-kyc-complete.png`, fullPage: true })

  // --- rejection path on a second application ---
  const id2 = await createSubmitted(ctx.request)
  await page.goto(`${BASE}/los/applications/${id2}`)
  await page.getByTestId('kyc-PRIMARY-PAN').getByText('Passed').waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'Reject application' }).click()
  const rj = page.getByRole('dialog')
  ok('reject needs a reason', await rj.getByRole('button', { name: 'Reject application' }).isDisabled())
  await rj.locator('#f-reasonCode').selectOption('KYC_FAILED')
  await rj.locator('#f-stageRemarks').fill('Customer could not provide bank proof')
  await rj.getByRole('button', { name: 'Reject application' }).click()
  await page.getByText('Application rejected.').waitFor()
  ok('rejected with reason shown in summary', (await page.locator('dl').first().textContent()).includes('Kyc failed'))
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-kyc-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
