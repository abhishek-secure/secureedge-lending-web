// Document stage browser test (LOS stage 3). Needs the backend with ClamAV (or ANTIVIRUS_MODE=none)
// and the mock Verify Edge. Usage: BASE_URL=... FILES_DIR=e2e/files node e2e/e2e-docs.mjs
// FILES_DIR must contain: pan-card.pdf address.pdf statement.pdf slip-old.pdf slip-current.pdf notes.txt
// invoice.pdf (the EICAR test string - see e2e/README).
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? 'e2e/screenshots'
const FILES = process.env.FILES_DIR ?? 'e2e/files'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? '  ok  ' : '  FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const pick = (n) => Array.from({ length: n }, () => L[Math.floor(Math.random() * 26)]).join('')

async function apiLogin(request, user) {
  const r = await request.post(`${BASE}/api/v1/auth/login`, { data: { username: user, password: 'Secure@123' } })
  return { Authorization: `Bearer ${(await r.json()).data.accessToken}` }
}

async function signIn(page, user) {
  await page.goto(`${BASE}/login`)
  await page.getByPlaceholder('e.g. maker').fill(user)
  await page.getByPlaceholder('••••••••').fill('Secure@123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
}

async function signOut(page) {
  await page.getByRole('button', { name: /^User menu for/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
}

/** Clicks an Upload button and feeds the OS file chooser. */
async function uploadVia(page, row, buttonName, file) {
  const chooser = page.waitForEvent('filechooser')
  await row.getByRole('button', { name: buttonName }).click()
  await (await chooser).setFiles(`${FILES}/${file}`)
}

const browser = await chromium.launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1100 }, acceptDownloads: true })
const page = await ctx.newPage()
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && consoleErrors.push(m.text()))

try {
  const maker = await apiLogin(ctx.request, 'maker')
  const created = await ctx.request.post(`${BASE}/api/v1/los/applications`, { headers: maker, data: {
    channel: 'BRANCH', productCode: 'PL_SALARIED', branchCode: 'PAT001', requestedAmount: 400000, tenureMonths: 48,
    purpose: 'HOME_RENOVATION', primaryApplicant: { address: { line1: '12 Gandhi Maidan Road', pincode: '800001' }, name: 'Rohan Mehta', dob: '1985-05-20', pan: `${pick(5)}6543${pick(1)}`,
      mobile: '9822233344', employmentType: 'SALARIED', monthlyIncome: 90000 } } })
  const id = (await created.json()).data.applicationId
  const url = `${BASE}/los/applications/${id}`

  // ---- maker uploads during DRAFT
  await signIn(page, 'maker')
  await page.goto(url)
  const row = (t) => page.getByTestId(`doc-PRIMARY-${t}`)
  await row('PAN_CARD').waitFor()
  ok('checklist shows product items (salary slip mandatory)', (await row('SALARY_SLIP').textContent()).includes('Mandatory'))
  ok('progress starts at 0 of 4', (await page.getByTestId('docs-progress').textContent()) === '0 of 4 mandatory verified')

  await uploadVia(page, row('PAN_CARD'), 'Upload', 'notes.txt')
  await page.getByText('Only PDF, JPG and PNG files are accepted.').waitFor()
  ok('wrong extension blocked in the browser', true)

  // Needs the backend's antivirus on (ClamAV). SKIP_AV=1 skips it where ANTIVIRUS_MODE=none (local laptop).
  if (process.env.SKIP_AV) ok('EICAR check skipped (SKIP_AV=1: antivirus off on this backend)', true)
  else {
    await uploadVia(page, row('PAN_CARD'), 'Upload', 'invoice.pdf')
    await page.getByText('The file failed the virus scan and was not stored').waitFor({ timeout: 15000 })
    ok('EICAR disguised as PDF blocked by antivirus', (await row('PAN_CARD').textContent()).includes('Missing'))
  }

  for (const [type, file] of [['PAN_CARD', 'pan-card.pdf'], ['ADDRESS_PROOF', 'address.pdf'],
    ['BANK_STATEMENT', 'statement.pdf'], ['SALARY_SLIP', 'slip-old.pdf']]) {
    await uploadVia(page, row(type), 'Upload', file)
    await row(type).getByText('Awaiting verification', { exact: true }).waitFor({ timeout: 15000 })
  }
  ok('4 mandatory documents uploaded (multipart works through proxy)', true)
  ok('uploader has no Verify buttons on own uploads', (await page.getByRole('button', { name: 'Verify' }).count()) === 0)

  // browser download of an uploaded file
  const dl = page.waitForEvent('download')
  await row('PAN_CARD').getByRole('button', { name: 'pan-card.pdf' }).click()
  const download = await dl
  const savedPath = await download.path()
  ok('download saves original bytes with name',
    download.suggestedFilename() === 'pan-card.pdf' && readFileSync(savedPath).equals(readFileSync(`${FILES}/pan-card.pdf`)))

  // ---- move to DOCS_PENDING through the API (submit + KYC)
  await ctx.request.post(`${BASE}/api/v1/los/applications/${id}/submit`, { headers: maker })
  const appRes = await (await ctx.request.get(`${BASE}/api/v1/los/applications/${id}`, { headers: maker })).json()
  const primary = appRes.data.applicants[0].id
  for (let i = 0; i < 40; i++) {
    const k = await (await ctx.request.get(`${BASE}/api/v1/los/applications/${id}/kyc`, { headers: maker })).json()
    if (k.data.applicants[0].checks.find((c) => c.checkType === 'PAN').state === 'PASSED') break
    await page.waitForTimeout(150)
  }
  await ctx.request.post(`${BASE}/api/v1/los/applications/${id}/kyc/PENNY_DROP`, { headers: maker,
    data: { applicantId: primary, accountNumber: '50100077665544', ifsc: 'HDFC0001234' } })
  const analystApi = await apiLogin(ctx.request, 'analyst')
  await ctx.request.post(`${BASE}/api/v1/los/applications/${id}/kyc/complete`, { headers: analystApi })

  // ---- analyst verifies, rejects the old salary slip
  await signOut(page)
  await signIn(page, 'analyst')
  await page.goto(url)
  await page.locator('h1').getByText('Docs Pending', { exact: true }).waitFor()
  for (const type of ['PAN_CARD', 'ADDRESS_PROOF', 'BANK_STATEMENT']) {
    await row(type).getByRole('button', { name: 'Verify' }).click()
    await row(type).getByText('Verified', { exact: true }).waitFor()
  }
  await row('SALARY_SLIP').getByRole('button', { name: 'Reject' }).click()
  const dlg = page.getByRole('dialog')
  ok('reject needs a reason', await dlg.getByRole('button', { name: 'Reject document' }).isDisabled())
  await dlg.locator('#f-docRejectRemarks').fill('Slip is from 2025, need last 3 months')
  await dlg.getByRole('button', { name: 'Reject document' }).click()
  await row('SALARY_SLIP').getByText('Rejected', { exact: true }).waitFor()
  ok('progress 3 of 4, no hand-off yet', (await page.getByTestId('docs-progress').textContent()) === '3 of 4 mandatory verified'
    && (await page.getByRole('button', { name: 'Send to credit assessment' }).count()) === 0)
  await page.screenshot({ path: `${SHOTS}/13-docs-review.png`, fullPage: true })

  // ---- maker replaces the slip; analyst verifies and hands off
  await signOut(page)
  await signIn(page, 'maker')
  await page.goto(url)
  ok('uploader sees rejection reason', (await row('SALARY_SLIP').textContent()).includes('need last 3 months'))
  await uploadVia(page, row('SALARY_SLIP'), 'Upload new', 'slip-current.pdf')
  await row('SALARY_SLIP').getByText('Awaiting verification', { exact: true }).waitFor({ timeout: 15000 })
  await signOut(page)
  await signIn(page, 'analyst')
  await page.goto(url)
  await row('SALARY_SLIP').getByRole('button', { name: 'Verify' }).click()
  await page.getByRole('button', { name: 'Send to credit assessment' }).waitFor()
  await page.getByRole('button', { name: 'Send to credit assessment' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send' }).click()
  await page.getByText('All mandatory documents verified. The application moved to credit assessment.').waitFor()
  ok('status Credit Assessment', await page.locator('h1').getByText('Credit Assessment', { exact: true }).isVisible())
  ok('uploads closed after hand-off', (await page.getByRole('button', { name: /^Upload/ }).count()) === 0)
  await page.screenshot({ path: `${SHOTS}/14-docs-complete.png`, fullPage: true })
} catch (e) {
  results.push('  FAIL exception: ' + e.message.split('\n')[0])
  await page.screenshot({ path: `${SHOTS}/zz-docs-failure.png`, fullPage: true })
} finally {
  ok('no JS errors in console', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  console.log(results.join('\n'))
  console.log(`\n${results.filter((r) => r.includes('ok ')).length} passed, ${results.filter((r) => r.includes('FAIL')).length} failed`)
  await browser.close()
}
