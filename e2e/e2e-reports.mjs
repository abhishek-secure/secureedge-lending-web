// Reports browser test: catalogue by permission, preview, async CSV + download, auditor report, SOA PDF.
// Usage: BASE_URL=... node e2e/e2e-reports.mjs   (dev data from earlier suites: at least one disbursed loan)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, token } from './lib.mjs'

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
  await signIn(page, 'accounts')
  await page.getByRole('link', { name: 'Reports' }).click()
  await page.locator('#f-rptCode option').nth(1).waitFor({ state: 'attached' })
  const options = await page.locator('#f-rptCode option').allTextContents()
  ok('catalogue lists Blueprint reports incl. CIC file', options.some((o) => o.includes('Disbursal register')) && options.some((o) => o.includes('CIC bureau file')))
  ok('audit report hidden without AUDIT:VIEW', !options.some((o) => o.includes('Audit & user activity')))
  await page.locator('#f-rptCode').selectOption('DISBURSAL_REGISTER')
  await page.locator('#f-rptFrom').fill('2026-01-01')
  await page.getByRole('button', { name: 'Preview' }).click()
  await page.getByTestId('rpt-table').waitFor()
  const rows = await page.getByTestId('rpt-table').locator('tbody tr').count()
  ok('disbursal register preview has rows', rows > 0, `${rows} rows`)
  await page.getByRole('button', { name: 'Generate CSV' }).click()
  const readyBtn = page.getByTestId('rpt-files').getByRole('button', { name: 'CSV' }).first()
  for (let i = 0; i < 10 && !(await readyBtn.count()); i++) { await page.getByRole('button', { name: 'Refresh' }).click(); await page.waitForTimeout(800) }
  const dl = page.waitForEvent('download')
  await readyBtn.click()
  const file = await dl
  ok('CSV generated and downloaded', file.suggestedFilename().endsWith('.csv'), file.suggestedFilename())
  await page.screenshot({ path: `${SHOTS}/26-reports.png`, fullPage: true })

  const acc = await token(ctx.request, 'accounts')
  const loanId = (await (await ctx.request.get(`${BASE}/api/v1/lms/loan-accounts`, { headers: acc })).json()).data.content[0].id
  await page.goto(`${BASE}/lms/loans/${loanId}`)
  const dl2 = page.waitForEvent('download')
  await page.getByTestId('loan-docs').getByRole('button', { name: 'Statement of account (PDF)' }).click()
  ok('statement of account PDF downloaded', (await dl2).suggestedFilename().startsWith('SOA-'))
  await signOut(page)

  await signIn(page, 'auditor')
  await page.getByRole('link', { name: 'Reports' }).click()
  await page.locator('#f-rptCode option').nth(1).waitFor({ state: 'attached' })
  await page.locator('#f-rptCode').selectOption('AUDIT_ACTIVITY')
  await page.getByRole('button', { name: 'Preview' }).click()
  await page.getByTestId('rpt-table').waitFor()
  ok('auditor runs audit & user activity report', (await page.getByTestId('rpt-table').textContent()).includes('DOWNLOAD_DISBURSAL_REGISTER'))
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-reports-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
