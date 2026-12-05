// Restructure browser test: overdue loan -> ops requests (preview) -> branch manager approves -> Restructured, NPA sub-standard.
// Usage: BASE_URL=... node e2e/e2e-restructure.mjs   (dev profile)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, toReadyForDisbursal, toSanctioned, toUnderwriting, token } from './lib.mjs'

const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1200 } })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const appId = await toUnderwriting(ctx.request, { name: 'Neha Sinha', digits: '4321' })
  await toSanctioned(ctx.request, appId)
  await toReadyForDisbursal(ctx.request, appId)
  const ops = await token(ctx.request, 'ops')
  const get = async (p) => (await (await ctx.request.get(`${BASE}/api/v1${p}`, { headers: ops })).json()).data
  let loanId
  for (let i = 0; i < 30 && !loanId; i++) { loanId = (await get(`/lms/loan-accounts?applicationId=${appId}`)).content[0]?.id; if (!loanId) await new Promise((r) => setTimeout(r, 300)) }
  await ctx.request.post(`${BASE}/api/v1/lms/loan-accounts/${loanId}/disbursals`, { headers: { ...ops, 'Idempotency-Key': `RS-${appId}` }, data: { mode: 'NEFT' } })
  for (let i = 0; i < 30 && (await get(`/lms/loan-accounts/${loanId}`)).loan.status !== 'ACTIVE'; i++) await new Promise((r) => setTimeout(r, 1000))
  for (let i = 0; i < 80 && (await get(`/lms/loan-accounts/${loanId}`)).loan.dpd === 0; i++) await ctx.request.post(`${BASE}/api/v1/admin/eod/run`, { headers: ops })
  ok('loan overdue', (await get(`/lms/loan-accounts/${loanId}`)).loan.dpd > 0)

  await signIn(page, 'ops')
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  const form = page.getByTestId('restructure-form')
  await form.waitFor()
  await page.locator('#f-rsRoi').fill('10.50')
  await page.locator('#f-rsEmis').fill('40')
  await page.locator('#f-rsIo').selectOption('2')
  await page.locator('#f-rsReason').fill('Temporary loss of income, new job confirmed')
  await form.getByRole('button', { name: 'Request restructure' }).click()
  await page.getByTestId('restructure-pending').waitFor()
  ok('preview shows new EMI on capitalised principal', /EMIs of ₹[\d,]+/.test(await page.getByTestId('restructure-pending').textContent()))
  ok('requester cannot approve', (await page.getByRole('button', { name: 'Approve restructure' }).count()) === 0)
  await signOut(page)

  await signIn(page, 'bm')
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  await page.getByRole('button', { name: 'Approve restructure' }).click()
  await page.getByText(/Restructure approved/).waitFor()
  const h1 = await page.locator('h1').textContent()
  ok('status Restructured, asset class NPA sub-standard', h1.includes('Restructured') && h1.includes('Sub-standard'), h1)
  ok('monitoring period shown', (await page.locator('main').textContent()).includes('monitoring period until'))
  await page.screenshot({ path: `${SHOTS}/25-restructured.png`, fullPage: true })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-restructure-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
