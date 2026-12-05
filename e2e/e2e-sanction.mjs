// Underwriting + sanction browser test (LOS stages 5-6): L2 deviation -> regional office -> sanction.
// Usage: BASE_URL=... node e2e/e2e-sanction.mjs   (dev seed users incl. bm / rm; mock bureau)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, toUnderwriting } from './lib.mjs'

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
  // digits 0020: bureau 670 -> MIN_BUREAU_SCORE deviation (L2)
  const id = await toUnderwriting(ctx.request, { name: 'Kiran Joshi', digits: '0020' })
  const url = `${BASE}/los/applications/${id}`

  // ---- analyst: policy check, justify, appraise, submit
  await signIn(page, 'analyst')
  await page.goto(url)
  await page.getByRole('button', { name: 'Run policy check' }).click()
  await page.getByTestId('policy-results').waitFor()
  ok('11 rules evaluated, 10 passed', (await page.getByText('10 of 11 rules passed').count()) === 1)
  const dev = page.getByTestId('deviation-MIN_BUREAU_SCORE')
  ok('deviation L2 shows actual value', (await dev.textContent()).includes('bureauScore=670') && (await dev.textContent()).includes('L2'))
  ok('submit blocked with reasons', (await page.getByTestId('uw-blockers').textContent()).includes('Justify deviation MIN_BUREAU_SCORE'))
  await dev.getByLabel('Justification for MIN_BUREAU_SCORE').fill('Score 670 close to cut-off; FOIR 40% and 9 years with employer')
  await dev.getByRole('button', { name: 'Save' }).click()
  await dev.getByText('Score 670 close to cut-off').waitFor()
  await page.locator('#f-uwTenure').fill('36')
  await page.locator('#f-uwAmount').fill('300000')
  await page.locator('#f-uwNotes').fill('Salaried, income verified from slips and statement. Recommend approval with standard conditions.')
  await page.getByRole('button', { name: 'Save appraisal note' }).click()
  await page.getByTestId('appraisal-note').waitFor()
  await page.getByRole('button', { name: 'Submit' }).click()
  await page.getByText('Submitted for deviation approval.').waitFor()
  ok('status Deviation Approval', await page.locator('h1').getByText('Deviation Approval', { exact: true }).isVisible())
  await page.screenshot({ path: `${SHOTS}/16-underwriting.png`, fullPage: true })
  await signOut(page)

  // ---- branch manager: case not in inbox (needs RO)
  await signIn(page, 'bm')
  await page.getByRole('link', { name: 'My tasks' }).first().click()
  await page.waitForURL('**/tasks')
  await page.waitForTimeout(800)
  ok('branch manager inbox does not hold the L2 case', !(await page.locator('main').textContent()).includes('Kiran Joshi') &&
    (await page.locator(`a[href="/los/applications/${id}"]`).count()) === 0)
  await signOut(page)

  // ---- regional manager: inbox -> approve deviation -> sanction
  await signIn(page, 'rm')
  await page.goto(`${BASE}/tasks`)
  const taskLink = page.locator(`a[href="/los/applications/${id}"]`)
  await taskLink.waitFor()
  ok('regional manager inbox has the case', true)
  await taskLink.click()
  await page.getByTestId('deviation-MIN_BUREAU_SCORE').getByRole('button', { name: 'Approve' }).click()
  await page.locator('#f-devRemarks').fill('Acceptable: strong FOIR and stable employment')
  await page.getByRole('dialog').getByRole('button', { name: 'Approve deviation' }).click()
  await page.getByText('All deviations approved. Sent for sanction.').waitFor()
  ok('status Pending Sanction', await page.locator('h1').getByText('Pending Sanction', { exact: true }).isVisible())
  ok('authority panel shows RO requirement', (await page.getByTestId('authorities').textContent()).includes('@ RO'))

  const form = page.getByTestId('sanction-form')
  ok('ROI pre-filled with risk premium (11.50 + 1.00)', (await page.locator('#f-snRoi').inputValue()) === '12.50')
  await form.getByRole('button', { name: 'Add condition' }).click()
  await form.getByLabel('Condition 1', { exact: true }).fill('e-NACH mandate registered before disbursal')
  await page.locator('#f-snRemarks').fill('Approved with standard conditions')
  await form.getByRole('button', { name: 'Sanction loan' }).click()
  await page.getByText('Loan sanctioned.').waitFor()
  ok('status Sanctioned', await page.locator('h1').getByText('Sanctioned', { exact: true }).isVisible())
  const card = page.getByTestId('sanction-ACTIVE')
  const text = await card.textContent()
  ok('sanction locks amount, ROI, EMI, fee', /SAN\/PAT001\/\d{4}\/\d{6}/.test(text) && text.includes('₹3,00,000') && text.includes('12.50%')
    && text.includes('₹4,500') && text.includes('₹810'), text.slice(0, 160))
  ok('condition recorded', text.includes('e-NACH mandate registered before disbursal'))
  await page.screenshot({ path: `${SHOTS}/17-sanctioned.png`, fullPage: true })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-sanction-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
