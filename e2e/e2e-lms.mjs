// LMS browser test: loan account -> disbursal (CBS outbox) -> schedule -> EOD to first EMI -> overdue -> receipt -> current.
// Usage: BASE_URL=... node e2e/e2e-lms.mjs   (dev profile; mock CBS / Verify Edge)
import { chromium } from 'playwright'
import { BASE, signIn, toReadyForDisbursal, toSanctioned, toUnderwriting, token } from './lib.mjs'

const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1200 }, acceptDownloads: true })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const appId = await toUnderwriting(ctx.request, { name: 'Pooja Verma', digits: '4321' })
  await toSanctioned(ctx.request, appId)
  await toReadyForDisbursal(ctx.request, appId)
  const ops = await token(ctx.request, 'ops')
  let loanId
  for (let i = 0; i < 30 && !loanId; i++) {
    loanId = (await (await ctx.request.get(`${BASE}/api/v1/lms/loan-accounts?applicationId=${appId}`, { headers: ops })).json()).data.content[0]?.id
    if (!loanId) await new Promise((r) => setTimeout(r, 300))
  }

  await signIn(page, 'ops')
  await page.getByRole('link', { name: 'Loan accounts' }).click()
  await page.getByTestId('loan-table').waitFor()
  await page.locator(`a[href="/lms/loans/${loanId}"]`).click()
  await page.getByRole('button', { name: 'Disburse full amount' }).waitFor()
  ok('loan created from handoff, status Created', (await page.locator('h1').textContent()).includes('Created'))
  ok('net credit shown after fee + GST', (await page.locator('main').textContent()).includes('₹2,94,690.00'))
  await page.getByRole('button', { name: 'Disburse full amount' }).click()
  await page.getByText(/Disbursed\. UTR CBS/).waitFor({ timeout: 40000 })
  ok('disbursed via CBS outbox; loan Active', (await page.locator('h1').textContent()).includes('Active'))
  await page.getByTestId('schedule-table').waitFor()
  ok('36-instalment schedule', (await page.getByTestId('schedule-table').locator('tbody tr').count()) === 36)
  const firstDue = await page.getByTestId('schedule-table').locator('tbody tr').first().locator('td').nth(1).textContent()
  await page.screenshot({ path: `${SHOTS}/20-loan-active.png`, fullPage: true })

  // EOD through the first due date + 1 day (API, as the bank's scheduler would)
  const loanApi = async () => (await (await ctx.request.get(`${BASE}/api/v1/lms/loan-accounts/${loanId}`, { headers: ops })).json()).data
  let runs = 0
  while ((await loanApi()).loan.dpd === 0 && runs < 80) {
    const r = await (await ctx.request.post(`${BASE}/api/v1/admin/eod/run`, { headers: ops })).json()
    if (r.data?.status !== 'COMPLETED') throw new Error('EOD failed ' + JSON.stringify(r).slice(0, 200))
    runs++
  }
  ok(`EOD rolled ${runs} days to first EMI (${firstDue.trim()}) + 1`, runs > 0 && runs < 80)
  await page.reload()
  await page.locator('h1').getByText('DPD 1').waitFor()
  ok('loan Overdue with DPD 1', (await page.locator('h1').textContent()).includes('Overdue'))
  // dues + any late-payment charge already levied (charges are appropriated first)
  const snap = await loanApi()
  const emi = Number((snap.openDues.reduce((s, d) => s + Number(d.interestOutstanding) + Number(d.principalOutstanding), 0)
    + Number(snap.balances.chargesDue)).toFixed(2))

  await page.locator('#f-rcpAmount').fill(String(emi))
  await page.locator('#f-rcpMode').selectOption('UPI')
  await page.locator('#f-rcpRef').fill(`UPI${Date.now()}`)
  await page.getByRole('button', { name: 'Post receipt' }).click()
  await page.getByTestId('receipt-result').waitFor()
  const res = await page.getByTestId('receipt-result').textContent()
  ok('receipt appropriated: charges, then overdue interest, then principal',
    /Charges charge[\s\S]*Overdue interest #1[\s\S]*Overdue principal #1/.test(res), res.slice(0, 160))

  await page.getByRole('link', { name: 'End of day' }).click()
  await page.getByRole('button', { name: 'Run EOD' }).click()
  await page.getByText(/EOD for .*: COMPLETED/).waitFor()
  ok('EOD run from the UI', true)
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  await page.getByTestId('balances').waitFor()
  ok('back to Active, no DPD', (await page.locator('h1').textContent()).includes('Active') && !(await page.locator('h1').textContent()).includes('DPD'))
  ok('asset class shown as Standard', (await page.getByTestId('asset-class').textContent()) === 'Standard')
  await page.getByRole('link', { name: 'Asset quality' }).click()
  await page.getByTestId('aq-table').waitFor()
  ok('asset quality page lists the portfolio by class', (await page.getByTestId('aq-table').textContent()).includes('Standard'))
  await page.screenshot({ path: `${SHOTS}/21-loan-after-receipt.png`, fullPage: true })

  // part-prepayment, then foreclose and close (loan 360)
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  const emiBefore = (await loanApi()).loan.emi
  await page.locator('#f-preAmount').fill('50000')
  await page.getByTestId('prepay-form').getByRole('button', { name: 'Prepay' }).click()
  await page.getByText(/Prepaid .* New EMI/).waitFor()
  const emiAfter = (await loanApi()).loan.emi
  ok('part-prepayment lowers the EMI', Number(emiAfter) < Number(emiBefore), `${emiBefore} -> ${emiAfter}`)
  await page.getByRole('button', { name: 'Foreclosure quote for today' }).click()
  await page.getByTestId('fc-quote').waitFor()
  ok('quote shows charge + GST for a fixed-rate loan', !(await page.getByTestId('fc-quote').textContent()).includes('waived'))
  await page.getByRole('button', { name: /Receive .* and close/ }).click()
  await page.getByText('Loan foreclosed and closed. NOC issued.').waitFor()
  ok('loan Closed', (await page.locator('h1').textContent()).includes('Closed'))
  const dl = page.waitForEvent('download')
  await page.getByTestId('closure').getByRole('button', { name: 'Download NOC' }).click()
  ok('NOC downloaded', (await dl).suggestedFilename().startsWith('NOC-'))
  await page.locator('#f-relRemarks').fill('Originals returned at branch, receipt signed')
  await page.getByRole('button', { name: 'Mark documents released' }).click()
  await page.getByTestId('closure').getByText(/released /).waitFor()
  ok('document release recorded', true)
  await page.screenshot({ path: `${SHOTS}/23-loan-closed.png`, fullPage: true })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-lms-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
