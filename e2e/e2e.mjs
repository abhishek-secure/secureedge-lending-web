import { chromium } from 'playwright'
// Usage: BASE_URL=https://uat.yourbank.in node e2e/e2e.mjs   (needs dev seed users; creates test data)
const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const results = []
const ok = (name, cond, extra = '') => { results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`) }
const rnd = (n, chars) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
const pan = () => rnd(5, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') + rnd(4, '0123456789') + rnd(1, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const consoleErrors = []
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message))

try {
  // 1. unauthenticated -> login
  await page.goto(BASE + '/los/applications')
  await page.waitForURL('**/login')
  ok('protected route redirects to /login', page.url().endsWith('/login'))
  await page.screenshot({ path: `${SHOTS}/01-login.png` })

  // 2. bad password shows server message
  await page.getByPlaceholder('e.g. maker').fill('maker')
  await page.getByPlaceholder('••••••••').fill('wrong')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Invalid username or password').waitFor({ timeout: 5000 })
  ok('wrong password message shown', true)

  // 3. login
  await page.getByPlaceholder('••••••••').fill('Secure@123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/los/applications')
  ok('after login, returns to originally requested page', true)
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await page.getByText('Recent applications').waitFor()
  ok('dashboard loads', true)
  ok('font is Poppins (self-hosted)', await page.evaluate(() => document.fonts.check('600 14px Poppins')))
  await page.screenshot({ path: `${SHOTS}/02-dashboard.png` })

  // 4. new application
  await page.getByRole('link', { name: 'New Application' }).click()
  await page.locator('#f-productCode').selectOption('PL_SALARIED')
  ok('branch defaulted to user branch', (await page.locator('#f-branchCode').inputValue()) === 'PAT001')
  await page.locator('#f-requestedAmount').fill('300000')
  await page.locator('#f-tenureMonths').fill('36')
  await page.locator('#f-purpose').selectOption('MEDICAL')
  await page.getByText('Indicative EMI').waitFor({ timeout: 5000 })
  ok('indicative EMI shown live', (await page.getByText('Indicative EMI').textContent()).includes('9,892.80'))
  // client sends bad PAN -> server field error rendered under field
  await page.locator('#f-primaryApplicant-name').fill('Asha Verma')
  await page.locator('#f-primaryApplicant-dob').fill('1991-03-15')
  await page.locator('#f-primaryApplicant-pan').fill('bad')
  await page.locator('#f-primaryApplicant-mobile').fill('9812345678')
  await page.locator('#f-primaryApplicant-employmentType').selectOption('SALARIED')
  await page.locator('#f-primaryApplicant-monthlyIncome').fill('65000')
  // current address of the primary applicant: required since backend LOS-114
  await page.locator('#f-primaryApplicant-address-line1').fill('12 Gandhi Maidan Road')
  await page.locator('#f-primaryApplicant-address-pincode').fill('800001')
  await page.getByText(/Patna, Bihar/).first().waitFor({ timeout: 5000 })
  ok('pincode filled city and state from the master', true)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByText('Invalid PAN format').waitFor({ timeout: 5000 })
  ok('server validation error shown under PAN field', true)
  await page.screenshot({ path: `${SHOTS}/03-new-application-validation.png`, fullPage: true })

  const p1 = pan()
  await page.locator('#f-primaryApplicant-pan').fill(p1.toLowerCase())
  ok('PAN auto-uppercased', (await page.locator('#f-primaryApplicant-pan').inputValue()) === p1)
  await page.locator('#f-primaryApplicant-employer').fill('Infosys')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.waitForURL(/\/los\/applications\/\d+$/)
  await page.getByText(/Draft LOS\/PAT001\/\d{4}\/\d{6} created/).waitFor()
  ok('draft created, success notice shown', true)
  const appUrl = page.url()

  // 5. add co-applicant
  await page.getByRole('button', { name: 'Add co-applicant / guarantor' }).click()
  await page.locator('#f-relationship').selectOption('SPOUSE')
  await page.locator('#f-person-name').fill('Rohit Verma')
  await page.locator('#f-person-dob').fill('1989-08-20')
  await page.locator('#f-person-pan').fill(pan())
  await page.locator('#f-person-mobile').fill('9812300000')
  await page.locator('#f-person-employmentType').selectOption('SELF_EMPLOYED')
  await page.locator('#f-person-monthlyIncome').fill('40000')
  await page.getByRole('button', { name: 'Add person' }).click()
  await page.getByText('Applicant added.').waitFor()
  await page.locator('table tbody tr').nth(1).waitFor({ timeout: 5000 })
  ok('co-applicant added', (await page.locator('table tbody tr').count()) === 2)
  ok('PAN masked in table', (await page.locator('table tbody').textContent()).includes('XXXXXX'))

  // 6. auto-save edit
  await page.locator('#f-requestedAmount').fill('350000')
  await page.locator('#f-tenureMonths').fill('48')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByText('Draft saved.').waitFor()
  ok('draft edit saved, EMI recalculated', (await page.locator('dl').first().textContent()).includes('9,131'))
  await page.screenshot({ path: `${SHOTS}/04-application-draft.png`, fullPage: true })

  // 7. submit
  await page.getByRole('button', { name: 'Submit for KYC' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click()
  await page.getByText('Submitted. The application is now in KYC verification.').waitFor()
  ok('status now KYC Pending', await page.getByText('KYC Pending').first().isVisible())
  ok('edit disabled after submit', await page.locator('#f-requestedAmount').isDisabled())
  ok('submit button gone', (await page.getByRole('button', { name: 'Submit for KYC' }).count()) === 0)
  await page.screenshot({ path: `${SHOTS}/05-application-submitted.png`, fullPage: true })

  // 8. list + filter in URL
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Applications', exact: true }).click()
  await page.getByLabel('Status').selectOption('KYC_PENDING')
  await page.waitForURL(/status=KYC_PENDING/)
  await page.locator('table tbody tr').first().waitFor()
  ok('status filter reflected in URL and list', (await page.locator('table tbody').textContent()).includes('Asha Verma'))
  await page.screenshot({ path: `${SHOTS}/06-application-list.png` })

  // 9. cancel flow on the submitted app
  await page.goto(appUrl)
  await page.getByRole('button', { name: 'Cancel' }).first().click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('#f-reasonCode').selectOption('OTHER')
  ok('remarks required for OTHER', await dlg.getByRole('button', { name: 'Cancel application' }).isDisabled())
  await dlg.locator('#f-remarks').fill('Customer chose another lender')
  await dlg.getByRole('button', { name: 'Cancel application' }).click()
  await page.getByText('Application cancelled.').waitFor()
  ok('cancelled with reason', await page.getByText('Cancelled').first().isVisible())

  // 10. EMI calculator
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'EMI Calculator' }).click()
  await page.getByRole('button', { name: 'Calculate' }).click()
  await page.getByText('Monthly EMI').waitFor()
  await page.screenshot({ path: `${SHOTS}/07-emi-calculator.png` })
  ok('EMI calculator works', (await page.locator('main').textContent()).includes('16,488.00'))

  // 11. logout, then analyst sees no create menu and is blocked from the page
  await page.getByRole('button', { name: /^User menu for/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
  ok('logout returns to login', true)
  await page.getByPlaceholder('e.g. maker').fill('analyst')
  await page.getByPlaceholder('••••••••').fill('Secure@123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Recent applications').waitFor()
  ok('analyst: no New Application menu', (await page.getByRole('link', { name: 'New Application' }).count()) === 0)
  await page.goto(BASE + '/los/applications/new')
  ok('analyst: create page blocked', await page.getByText('You do not have access to this page').isVisible())

  // 12. session survives reload; expired access token is silently refreshed
  await page.goto(BASE + '/los/applications')
  await page.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('se-lending-session')); s.accessToken = 'expired.token.value'; sessionStorage.setItem('se-lending-session', JSON.stringify(s)) })
  await page.reload()
  await page.locator('table tbody tr').first().waitFor({ timeout: 8000 })
  ok('invalid access token -> silent refresh, list still loads', true)

  // 13. narrow screen
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(BASE + '/')
  await page.screenshot({ path: `${SHOTS}/08-mobile.png` })
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Applications' }).click()
  await page.waitForURL('**/los/applications')
  ok('mobile: menu drawer navigates and closes', (await page.getByRole('dialog', { name: 'Menu' }).count()) === 0)
  await page.screenshot({ path: `${SHOTS}/09-mobile-list.png` })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-failure.png`, fullPage: true })
} finally {
  const relevant = consoleErrors.filter((e) => !e.includes('401') && !e.includes('422') && !e.includes('400') && !e.includes('Failed to load resource'))
  ok('no JS / CSP errors in console', relevant.length === 0, relevant.slice(0, 3).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
