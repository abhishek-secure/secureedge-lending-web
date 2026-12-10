#!/usr/bin/env node
/**
 * API coverage: which backend endpoints the frontend calls, which it does not, and which frontend calls
 * no longer exist in the backend (renamed / removed APIs).
 *
 * Reads the backend source only (never writes to it): every *Controller.java under src/main/java.
 * Usage:
 *   npm run api:coverage                          # backend at ../secureedge-lending
 *   npm run api:coverage -- --backend=<path>      # other location
 *   npm run api:coverage -- --all                 # also list every connected endpoint
 *   npm run api:coverage -- --json                # machine-readable output
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const backend = resolve(args.find((a) => a.startsWith('--backend='))?.slice(10) ?? join(root, '..', 'secureedge-lending'))

/** Endpoints that never need a screen: provider callbacks, public links, dev tools. Reason shown in the report. */
const NO_UI = {
  'GET /api/v1/dev/sms/last': 'dev-only tool (reads the mock OTP SMS)',
  'POST /api/v1/dev/esign/sign-callback': 'dev-only tool (mock eSign signature)',
  'POST /api/v1/integrations/payment-link/callback': 'called by the payment gateway',
  'POST /api/v1/integrations/voice/callback': 'called by the voice / IVR provider',
  'POST /api/v1/integrations/whatsapp/webhook': 'called by WhatsApp',
  'GET /api/v1/integrations/whatsapp/webhook': 'called by WhatsApp (verification)',
  'POST /api/v1/integrations/esign/callback': 'called by the eSign provider',
  'GET /api/v1/public/communication/unsubscribe': "customer's unsubscribe link, served by the backend",
}
/** Not connected on purpose, with the reason. */
const DEFERRED = {
  'GET /api/v1/auth/me': 'returns login-token data, not fresh data; needs a backend change first',
}

const walk = (dir, test, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) { if (name !== 'node_modules' && name !== 'dist') walk(p, test, out) } else if (test(name)) out.push(p)
  }
  return out
}
const norm = (p) => ('/' + p).replace(/\/+/g, '/').replace(/\{[^}]*\}/g, '{x}').replace(/(\{x\})+/g, '{x}').replace(/\/$/, '')

// ---------------------------------------------------------------- backend
const javaRoot = join(backend, 'src', 'main', 'java')
try { statSync(javaRoot) } catch { console.error(`Backend source not found: ${javaRoot}\nUse --backend=<path>`); process.exit(1) }

/** "BASE + \"/x\"" or "\"/a\"" -> path, using the file's String constants. */
const javaPath = (expr, consts) => {
  const parts = [...expr.matchAll(/"((?:[^"\\]|\\.)*)"|\b([A-Z][A-Z0-9_]*)\b/g)]
  return parts.map((m) => (m[1] !== undefined ? m[1] : consts[m[2]] ?? '')).join('')
}

const endpoints = []
for (const file of walk(javaRoot, (n) => n.endsWith('Controller.java'))) {
  const src = readFileSync(file, 'utf8')
  const consts = Object.fromEntries([...src.matchAll(/static\s+final\s+String\s+(\w+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]))
  const cls = /@RequestMapping\s*\(([^)]*)\)\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:public\s+|final\s+|abstract\s+)*class\s/.exec(src)
  const clsExpr = cls ? cls[1].replace(/^\s*(value|path)\s*=\s*/, '').replace(/,\s*\w+\s*=.*$/s, '') : ''
  const prefix = cls ? javaPath(clsExpr, consts) : ''
  for (const m of src.matchAll(/@(Get|Post|Put|Delete|Patch)Mapping\b(?:\s*\(([^)]*)\))?/g)) {
    let expr = (m[2] ?? '').trim()
    const named = /(?:^|,)\s*(?:value|path)\s*=\s*(\{[^}]*\}|[^,]+)/.exec(expr)
    if (named) expr = named[1]
    else if (/^\w+\s*=/.test(expr)) expr = '' // only produces= / consumes=
    const paths = expr.startsWith('{') ? expr.slice(1, -1).split(',') : [expr]
    for (const p of paths) {
      endpoints.push({ method: m[1].toUpperCase(), path: norm(prefix + javaPath(p, consts)), controller: relative(javaRoot, file).split(/[\\/]/).pop() })
    }
  }
}

// ---------------------------------------------------------------- frontend
/** First argument of api.x( ... ), up to the comma or ")" at depth 0. */
const firstArg = (src, start) => {
  let depth = 0; let inTpl = false; let quote = null
  for (let i = start; i < src.length; i++) {
    const c = src[i]
    if (quote) { if (c === '\\') { i++; continue } if (c === quote) quote = null; continue }
    if (inTpl) { if (c === '\\') { i++; continue } if (c === '`') inTpl = false; else if (c === '$' && src[i + 1] === '{') { depth++; i++ } else if (c === '}' && depth > 0) depth-- ; continue }
    if (c === '`') { inTpl = true; continue }
    if (c === "'" || c === '"') { quote = c; continue }
    if (c === '(' || c === '{' || c === '[') depth++
    else if (c === ')' || c === '}' || c === ']') { if (depth === 0) return src.slice(start, i); depth-- }
    else if (c === ',' && depth === 0) return src.slice(start, i)
  }
  return src.slice(start)
}

const calls = []
for (const file of walk(join(root, 'src'), (n) => /\.(js|jsx)$/.test(n))) {
  const src = readFileSync(file, 'utf8')
  const strConsts = Object.fromEntries([...src.matchAll(/const\s+(\w+)\s*=\s*(['`])([^'`]*)\2/g)].map((m) => [m[1], m[3]]))
  const fnConsts = Object.fromEntries([...src.matchAll(/const\s+(\w+)\s*=\s*\([^)]*\)\s*=>\s*`([^`]*)`/g)].map((m) => [m[1], m[2]]))
  const resolveTpl = (tpl, depth = 0) => tpl.replace(/\$\{\s*(\w+)\s*(\([^}]*\))?\s*\}/g, (all, name, call) => {
    if (depth > 3) return '{x}'
    if (call && fnConsts[name] !== undefined) return resolveTpl(fnConsts[name], depth + 1)
    if (!call && strConsts[name] !== undefined && strConsts[name].startsWith('/')) return resolveTpl(strConsts[name], depth + 1)
    return '{x}'
  }).replace(/\$\{[^}]*\}/g, '{x}')
  for (const m of src.matchAll(/\b(?:api|client)\.(get|post|put|patch|delete|upload|download)\s*\(/g)) {
    const arg = firstArg(src, m.index + m[0].length).trim()
    let path = null
    if (/^[`'"]/.test(arg)) path = resolveTpl(arg.slice(1, -1))
    else if (/^\w+$/.test(arg) && strConsts[arg] !== undefined) path = resolveTpl(strConsts[arg])
    else if (/^\w+\(.*\)$/.test(arg) && fnConsts[arg.split('(')[0]] !== undefined) path = resolveTpl(fnConsts[arg.split('(')[0]])
    // apiClient.js defines the api helpers: their own client.x(url, ...) calls are not endpoints.
    if (!path && arg === 'url' && file.endsWith('apiClient.js')) continue
    if (!path) { calls.push({ method: '?', path: arg, file: relative(root, file).replaceAll('\\', '/'), unresolved: true }); continue }
    path = path.split('?')[0]
    const verb = m[1] === 'upload' ? 'POST' : m[1] === 'download' ? 'GET' : m[1].toUpperCase()
    calls.push({ method: verb, path: norm(path.startsWith('/api/') ? path : '/api/v1' + path), file: relative(root, file).replaceAll('\\', '/') })
  }
}

// ---------------------------------------------------------------- report
const key = (e) => `${e.method} ${e.path}`
const callKeys = new Set(calls.filter((c) => !c.unresolved).map(key))
const endpointKeys = new Set(endpoints.map(key))
const connected = endpoints.filter((e) => callKeys.has(key(e)))
const missing = endpoints.filter((e) => !callKeys.has(key(e)))
const noUi = missing.filter((e) => NO_UI[key(e)])
const deferred = missing.filter((e) => DEFERRED[key(e)])
const todo = missing.filter((e) => !NO_UI[key(e)] && !DEFERRED[key(e)])
const orphans = [...new Map(calls.filter((c) => !c.unresolved && !endpointKeys.has(key(c))).map((c) => [key(c), c])).values()]
const unresolved = calls.filter((c) => c.unresolved)

if (flag('json')) {
  console.log(JSON.stringify({ total: endpoints.length, connected: connected.length, todo, deferred, noUi, orphans, unresolved }, null, 2))
  process.exit(0)
}
const line = (e, note) => `  ${e.method.padEnd(6)} ${e.path.padEnd(64)} ${note ?? ''}`
console.log(`Backend: ${backend}`)
console.log(`Endpoints: ${endpoints.length} · connected: ${connected.length} · to do: ${todo.length} · deferred: ${deferred.length} · no UI needed: ${noUi.length}`)
console.log(`\nTO DO - backend endpoints with no frontend call (${todo.length})`)
todo.forEach((e) => console.log(line(e, e.controller)))
if (orphans.length) {
  console.log(`\nCHECK - frontend calls with no matching backend endpoint (${orphans.length}) - renamed or removed APIs?`)
  orphans.forEach((c) => console.log(line(c, c.file)))
}
if (unresolved.length) {
  console.log(`\nUNRESOLVED - api calls whose URL the script could not read (${unresolved.length}), check by hand`)
  unresolved.forEach((c) => console.log(`  ${c.file}: ${c.path}`))
}
console.log(`\nDEFERRED (${deferred.length})`)
deferred.forEach((e) => console.log(line(e, DEFERRED[key(e)])))
console.log(`\nNO UI NEEDED (${noUi.length})`)
noUi.forEach((e) => console.log(line(e, NO_UI[key(e)])))
if (flag('all')) {
  console.log(`\nCONNECTED (${connected.length})`)
  connected.sort((a, b) => a.path.localeCompare(b.path)).forEach((e) => console.log(line(e, e.controller)))
}
process.exit(0)
