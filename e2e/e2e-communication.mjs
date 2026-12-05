// Communication browser test (Blueprint 16.4 / 16.5): loan Communication tab (disbursal messages, WhatsApp opt-in,
// AI consent, dispute pause and resolve) and the admin Communication page (guardrail refusal, script maker-checker view).
// Usage: BASE_URL=... node e2e/e2e-communication.mjs   (dev profile; mock CBS / SMS / WhatsApp / voice)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, toReadyForDisbursal, toSanctioned, toUnderwriting, token } from './lib.mjs'

const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1200 } })
const page = await ctx.newPage()
page.on('dialog', (d) => d.accept('Borrower confirmed the amount after a call'))
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const appId = await toUnderwriting(ctx.request, { name: 'Meena Kumari', digits: '4321' })
  await toSanctioned(ctx.request, appId)
  await toReadyForDisbursal(ctx.request, appId)
  const ops = await token(ctx.request, 'ops')
  const get = async (p) => (await (await ctx.request.get(`${BASE}/api/v1${p}`, { headers: ops })).json()).data
  let loanId
  for (let i = 0; i < 30 && !loanId; i++) { loanId = (await get(`/lms/loan-accounts?applicationId=${appId}`)).content[0]?.id; if (!loanId) await new Promise((r) => setTimeout(r, 300)) }
  await ctx.request.post(`${BASE}/api/v1/lms/loan-accounts/${loanId}/disbursals`, { headers: { ...ops, 'Idempotency-Key': `E2E-COM-${appId}` }, data: { mode: 'NEFT' } })
  for (let i = 0; i < 30 && (await get(`/lms/loan-accounts/${loanId}`)).loan.status !== 'ACTIVE'; i++) await new Promise((r) => setTimeout(r, 1000))

  await signIn(page, 'ops')
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  await page.getByRole('tab', { name: 'Communication' }).click()
  const msgs = page.getByTestId('com-messages')
  await msgs.waitFor()
  ok('disbursal SMS listed', await msgs.getByText('LOAN_DISBURSED').count() > 0)
  ok('WhatsApp welcome suppressed without opt-in', await msgs.getByText('No opt in').count() > 0)
  await page.screenshot({ path: `${SHOTS}/com-01-timeline.png`, fullPage: true })

  await page.getByRole('button', { name: 'Record WhatsApp opt-in' }).click()
  await page.getByText('WhatsApp opt-in recorded.').waitFor()
  await page.getByRole('button', { name: 'Record AI consent' }).click()
  await page.getByText('AI consent recorded.').waitFor()
  ok('opt-in and AI consent recorded', await page.getByTestId('preferences').getByText('Opted in').count() === 1)

  await page.getByTestId('pauses').getByLabel('Remarks').fill('Borrower says the EMI amount is wrong')
  await page.getByRole('button', { name: 'Pause automated collection' }).click()
  await page.getByText('Automated collection paused.').waitFor()
  ok('dispute pause shown', await page.getByText(/Automated reminders and bot calls are paused/).count() === 1)
  await page.screenshot({ path: `${SHOTS}/com-02-paused.png`, fullPage: true })
  await page.getByTestId('pauses').getByRole('button', { name: 'Resolve' }).first().click()
  await page.getByText(/Pause resolved/).waitFor()
  ok('pause resolved', await page.getByText(/Automated reminders and bot calls are paused/).count() === 0)
  await signOut(page)

  await signIn(page, 'admin')
  await page.getByRole('link', { name: 'Communication' }).click()
  const steps = page.getByTestId('journey-steps')
  await steps.waitFor()
  ok('journey steps listed', await steps.locator('tbody tr').count() >= 20)
  const row = steps.locator('tr', { hasText: 'Due − 7' })
  await row.getByRole('button', { name: 'Edit' }).click()
  await row.locator('input').first().fill('07:00')
  await row.getByRole('button', { name: 'Save' }).click()
  await page.getByText(/only between 08:00 and 19:00/).waitFor()
  ok('guardrail: reminder before 08:00 refused', true)
  await row.getByRole('button', { name: 'Cancel' }).click()
  ok('approved scripts listed', await page.getByTestId('scripts').getByText('Approved').count() >= 3)
  await page.screenshot({ path: `${SHOTS}/com-03-admin.png`, fullPage: true })
} catch (e) {
  ok('unexpected error', false, e.message)
  await page.screenshot({ path: `${SHOTS}/com-error.png`, fullPage: true }).catch(() => {})
} finally {
  ok('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '))
  console.log(results.join('\n'))
  await browser.close()
  process.exit(results.some((r) => r.includes('FAIL')) ? 1 : 0)
}
