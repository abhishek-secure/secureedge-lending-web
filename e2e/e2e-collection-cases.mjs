// Collections browser test: overdue loan -> case allocated -> agent works it (RBI window aware) -> manager reassigns.
// Usage: BASE_URL=... node e2e/e2e-collection-cases.mjs   (dev profile)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, toReadyForDisbursal, toSanctioned, toUnderwriting, token } from './lib.mjs'

const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
const AGENTS = { 'Sohan Collection': 'agent1', 'Rekha Collection': 'agent2' }

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1200 } })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const appId = await toUnderwriting(ctx.request, { name: 'Deepak Yadav', digits: '4321' })
  await toSanctioned(ctx.request, appId)
  await toReadyForDisbursal(ctx.request, appId)
  const ops = await token(ctx.request, 'ops')
  const get = async (p) => (await (await ctx.request.get(`${BASE}/api/v1${p}`, { headers: ops })).json()).data
  let loanId
  for (let i = 0; i < 30 && !loanId; i++) { loanId = (await get(`/lms/loan-accounts?applicationId=${appId}`)).content[0]?.id; if (!loanId) await new Promise((r) => setTimeout(r, 300)) }
  await ctx.request.post(`${BASE}/api/v1/lms/loan-accounts/${loanId}/disbursals`, { headers: { ...ops, 'Idempotency-Key': `CC-${appId}` }, data: { mode: 'NEFT' } })
  for (let i = 0; i < 30 && (await get(`/lms/loan-accounts/${loanId}`)).loan.status !== 'ACTIVE'; i++) await new Promise((r) => setTimeout(r, 1000))
  const loanNo = (await get(`/lms/loan-accounts/${loanId}`)).loan.loanNo
  let kase
  for (let i = 0; i < 80 && !kase; i++) {
    await ctx.request.post(`${BASE}/api/v1/admin/eod/run`, { headers: ops })
    kase = (await get('/lms/collections/cases?status=OPEN')).find((c) => c.loan_no === loanNo)
  }
  ok('case opened by EOD when the loan became overdue', Boolean(kase))
  const agentName = (await get('/lms/collections/agents')).find((a) => a.id === kase.assigned_agent).name
  const agentUser = AGENTS[agentName]
  const otherName = Object.keys(AGENTS).find((n) => n !== agentName)

  await signIn(page, agentUser)
  await page.getByRole('link', { name: 'My collection cases' }).click()
  await page.getByTestId('case-table').getByRole('link', { name: loanNo }).click()
  await page.getByTestId('borrower-mobile').waitFor()
  ok('assigned agent sees the borrower contact', (await page.getByTestId('borrower-mobile').textContent()).includes('9833344455'))
  ok('agent has no Loan accounts menu', (await page.getByRole('link', { name: 'Loan accounts' }).count()) === 0)
  const windowClosed = (await page.getByText(/allowed only 08:00-19:00 IST/).count()) > 0
  if (windowClosed) {
    ok('outside 08:00-19:00 IST: save disabled with RBI notice', await page.getByRole('button', { name: 'Save' }).isDisabled())
  } else {
    await page.locator('#f-actType').selectOption('PTP')
    await page.locator('#f-actOutcome').selectOption('PROMISED')
    const d = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)
    await page.locator('#f-ptpDate').fill(d)
    await page.locator('#f-ptpAmount').fill('5000')
    await page.getByRole('button', { name: 'Save' }).click()
    await page.getByText('Ptp recorded.').waitFor()
    ok('promise to pay logged inside the window', (await page.getByTestId('activities').textContent()).includes('promised'))
  }
  await page.screenshot({ path: `${SHOTS}/24-collection-case.png`, fullPage: true })
  await signOut(page)

  await signIn(page, 'cmgr')
  await page.getByRole('link', { name: 'Collections', exact: true }).click()
  await page.getByTestId('case-table').getByRole('link', { name: loanNo }).click()
  await page.locator('#f-reassignAgent').waitFor()
  const option = page.locator('#f-reassignAgent option', { hasText: otherName })
  await page.locator('#f-reassignAgent').selectOption(await option.getAttribute('value'))
  await page.getByRole('button', { name: 'Reassign' }).click()
  await page.getByText('Case reassigned.').waitFor()
  ok('manager reassigned the case', (await page.locator('main').textContent()).includes(`Agent: ${otherName}`))
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-collection-cases-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
