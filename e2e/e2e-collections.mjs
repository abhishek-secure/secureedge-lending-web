// Collections browser test: NACH return (bounce charge), cash receipt, reversal maker (ops) -> checker (accounts).
// Usage: BASE_URL=... node e2e/e2e-collections.mjs   (dev profile; mock CBS / NACH)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, toReadyForDisbursal, toSanctioned, toUnderwriting, token } from './lib.mjs'

const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1200 } })
const page = await ctx.newPage()
page.on('dialog', (d) => d.accept('Cheque bounced after posting'))
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const appId = await toUnderwriting(ctx.request, { name: 'Ravi Shankar', digits: '4321' })
  await toSanctioned(ctx.request, appId)
  await toReadyForDisbursal(ctx.request, appId)
  const ops = await token(ctx.request, 'ops')
  const get = async (p) => (await (await ctx.request.get(`${BASE}/api/v1${p}`, { headers: ops })).json()).data
  let loanId
  for (let i = 0; i < 30 && !loanId; i++) { loanId = (await get(`/lms/loan-accounts?applicationId=${appId}`)).content[0]?.id; if (!loanId) await new Promise((r) => setTimeout(r, 300)) }
  await ctx.request.post(`${BASE}/api/v1/lms/loan-accounts/${loanId}/disbursals`, { headers: { ...ops, 'Idempotency-Key': `E2E-${appId}` }, data: { mode: 'NEFT' } })
  for (let i = 0; i < 30 && (await get(`/lms/loan-accounts/${loanId}`)).loan.status !== 'ACTIVE'; i++) await new Promise((r) => setTimeout(r, 1000))
  let runs = 0
  while ((await get(`/lms/loan-accounts/${loanId}/nach`)).length === 0 && runs < 80) {
    await ctx.request.post(`${BASE}/api/v1/admin/eod/run`, { headers: ops }); runs++
  }
  ok(`EMI presented by NACH after ${runs} EOD days`, runs > 0 && runs < 80)

  await signIn(page, 'ops')
  await page.getByRole('link', { name: 'NACH responses' }).click()
  const row = page.getByTestId('nach-pending').locator('tr', { has: page.locator(`a[href="/lms/loans/${loanId}"]`) })
  await row.waitFor()
  await row.getByRole('button', { name: 'Returned' }).click()
  await page.getByText(/instalment 1: returned/).waitFor()
  ok('presentation marked returned', true)
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  const balances = page.getByTestId('balances')
  await balances.waitFor()
  ok('bounce charge ₹500 due', /Charges due\s*₹500\.00/.test(await balances.textContent()))
  await page.getByRole('tab', { name: 'NACH' }).click()
  ok('NACH tab shows the return', (await page.locator('table').last().textContent()).includes('BOUNCED'))

  await page.locator('#f-rcpAmount').fill('500')
  await page.getByRole('button', { name: 'Post receipt' }).click()
  await page.getByTestId('receipt-result').waitFor()
  ok('cash receipt applied to the charge first', (await page.getByTestId('receipt-result').textContent()).includes('Charges charge'))
  await page.getByRole('tab', { name: 'Receipts' }).click()
  await page.getByRole('button', { name: 'Request reversal' }).first().click()
  await page.getByText('Reversal requested - awaiting a checker.').waitFor()
  ok('ops cannot approve (no button)', (await page.getByRole('button', { name: 'Approve reversal' }).count()) === 0)
  await signOut(page)

  await signIn(page, 'accounts')
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  await page.getByRole('tab', { name: 'Receipts' }).click()
  await page.getByRole('button', { name: 'Approve reversal' }).click()
  await page.getByText(/reversed\.$/).waitFor()
  ok('checker reversed the receipt', (await page.getByTestId('receipts-table').textContent()).includes('Reversed'))
  ok('charge due again', /Charges due\s*₹500\.00/.test(await page.getByTestId('balances').textContent()))
  await page.screenshot({ path: `${SHOTS}/22-collections.png`, fullPage: true })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-collections-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
