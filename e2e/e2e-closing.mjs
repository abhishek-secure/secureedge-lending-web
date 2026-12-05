// LOS stages 7-8 browser test: KFS acceptance by OTP, eSign (mock ASP), mandate, conditions, ready for disbursal.
// Usage: BASE_URL=... node e2e/e2e-closing.mjs   (dev profile: needs the /api/v1/dev endpoints and mock adapters)
import { chromium } from 'playwright'
import { BASE, signIn, signOut, toSanctioned, toUnderwriting, token } from './lib.mjs'

const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1300 }, acceptDownloads: true })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const id = await toUnderwriting(ctx.request, { name: 'Anil Kapoor', digits: '4321' })
  await toSanctioned(ctx.request, id, { conditions: [{ text: 'Employer confirmation letter', type: 'PRE_DISBURSAL' }] })
  const url = `${BASE}/los/applications/${id}`

  await signIn(page, 'maker')
  await page.goto(url)
  const figures = page.getByTestId('kfs-figures')
  for (let i = 0; i < 20 && !(await figures.count()); i++) { await page.waitForTimeout(500); await page.reload() }
  await figures.waitFor()
  ok('KFS figures: APR 12.74%, net ₹2,94,690', (await figures.textContent()).includes('12.74%') && (await figures.textContent()).includes('2,94,690'))
  ok('three generated documents listed', (await page.getByRole('button', { name: /Sanction letter|Key Fact Statement|Loan agreement/ }).count()) === 3)

  const acc = page.getByTestId('kfs-acceptance')
  ok('OTP disabled until KFS shown', await acc.getByRole('button', { name: 'Send OTP' }).isDisabled())
  const dl = page.waitForEvent('download')
  await acc.getByRole('button', { name: 'Open KFS for the customer' }).click()
  ok('KFS PDF downloaded for the customer', (await dl).suggestedFilename().startsWith('KFS-'))
  await acc.getByText(/Shown /).waitFor()
  await acc.getByRole('button', { name: 'Send OTP' }).click()
  await page.locator('#f-kfsOtp').waitFor()
  const maker = await token(ctx.request, 'maker')
  const sms = (await (await ctx.request.get(`${BASE}/api/v1/dev/sms/last?mobile=9833344455`, { headers: maker })).json()).data.text
  const otp = /is (\d{6})/.exec(sms)[1]
  await page.locator('#f-kfsOtp').fill(otp)
  await acc.getByRole('button', { name: 'Record acceptance' }).click()
  await page.getByText('KFS accepted by the customer. Agreement ready for eSign.').waitFor()
  ok('status Documentation after acceptance', await page.locator('h1').getByText('Documentation', { exact: true }).isVisible())
  ok('acceptance evidence shown (time, IP, device)', /Accepted[\s\S]*IP/.test(await page.getByTestId('kfs-acceptance').textContent()))

  await page.getByRole('button', { name: 'Send agreement for Aadhaar eSign' }).click()
  await page.getByRole('button', { name: 'Simulate customer signing (mock ASP)' }).click()
  await page.getByText('Agreement eSigned. Pre-disbursal checks can start.').waitFor()
  ok('status Pre-disbursal Check after eSign', await page.locator('h1').getByText('Pre-disbursal Check', { exact: true }).isVisible())
  await page.getByTestId('mandate').getByRole('button', { name: 'Register on verified account' }).click()
  await page.getByTestId('mandate').getByText(/UMRN NACH/).waitFor()
  ok('e-NACH mandate active with UMRN on masked account', (await page.getByTestId('mandate').textContent()).includes('XXXXXXXXXX5678'))
  await page.screenshot({ path: `${SHOTS}/18-documentation.png`, fullPage: true })
  await signOut(page)

  await signIn(page, 'ops')
  await page.goto(url)
  const checks = page.getByTestId('pd-checks')
  await checks.waitFor()
  ok('checklist shows the open condition', (await checks.textContent()).includes('Pre-disbursal conditions cleared') &&
    (await page.getByRole('button', { name: 'Ready for disbursal' }).count()) === 0)
  await page.getByLabel(/Clearing remarks for condition/).fill('Letter received and verified with HR')
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('button', { name: 'Ready for disbursal' }).waitFor()
  await page.getByRole('button', { name: 'Ready for disbursal' }).click()
  await page.getByText('Ready for disbursal - handed over to LMS / operations.').waitFor()
  ok('status Ready for Disbursal', await page.locator('h1').getByText('Ready for Disbursal', { exact: true }).isVisible())
  await page.screenshot({ path: `${SHOTS}/19-ready-for-disbursal.png`, fullPage: true })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-closing-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
