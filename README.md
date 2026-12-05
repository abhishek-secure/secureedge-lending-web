# SecureEdge Lending — web app

React UI for the SecureEdge LOS & LMS (`secureedge-lending` backend). Same brand system as the FRMS
frontend: brand tokens in `tailwind.config.js`, Poppins (bundled), SecureEdge logo.

| | |
|---|---|
| Stack | React 18 · Vite 5 · Tailwind 3 · React Router 6 · axios · lucide-react |
| Screens | Login · change password · dashboard · application list / new / 360 view · KYC & verification panel · documents panel · credit, underwriting, sanction, documentation and pre-disbursal panels · Loan accounts, Loan 360 (incl. Communication tab: messages, calls, bot conversations, payment links, preferences, pauses), End of day · Collections · Reports · My tasks inbox · Administration: AI settings, Communication (journeys, caps, scripts) · EMI calculator |
| Works on | desktop and mobile (drawer menu for BC agents / field staff) |

## Run locally

```bash
npm ci
npm run dev        # http://localhost:5173 — /api is proxied to http://localhost:8080
```
Start the backend first (see its README). Log in as `maker` / `Secure@123`.

## Scripts

| Command | |
|---|---|
| `npm run lint` | ESLint (must be clean) |
| `npm run build` | production build in `dist/` |
| `node e2e/e2e.mjs` | 26-step browser test of capture (Playwright: `npm i -D playwright && npx playwright install chromium`). Set `BASE_URL` for another environment. Creates test data — dev/UAT only |
| `e2e/make-files.sh && node e2e/e2e-docs.mjs` | 13-step document test: uploads, antivirus (EICAR), maker-checker, download, hand-off. Needs ClamAV or `ANTIVIRUS_MODE=none` on the backend |
| `node e2e/e2e-communication.mjs` | Communication test: loan timeline after disbursal, WhatsApp opt-in + AI consent, dispute pause / resolve, admin guardrail refusal (reminder before 08:00), approved scripts |
| `node e2e/e2e-reports.mjs` | 7-step reports test: permission-filtered catalogue, preview, async CSV download, SOA PDF, auditor report |
| `node e2e/e2e-restructure.mjs` | 6-step restructure test: request with preview (ops) → approval (bm) → Restructured, NPA sub-standard, monitoring |
| `node e2e/e2e-collection-cases.mjs` | 6-step collections test: case allocation, agent view (RBI window aware), manager reassign |
| `node e2e/e2e-collections.mjs` | 9-step collections test: NACH return → bounce charge, cash receipt, reversal maker (ops) → checker (accounts) |
| `node e2e/e2e-lms.mjs` | 10-step LMS test: disbursal via CBS outbox, schedule, EOD to first EMI, overdue, receipt, EOD |
| `node e2e/e2e-closing.mjs` | 11-step documentation → ready-for-disbursal test (KFS OTP, mock eSign, mandate, conditions). Dev profile only |
| `node e2e/e2e-sanction.mjs` | 13-step underwriting + sanction test (policy check, L2 deviation, inbox routing bm vs rm, sanction terms) |
| `node e2e/e2e-credit.mjs` | 13-step credit assessment test (consent, bureau, exclusion + stale guard, scorecard, hand-off). Needs `BUREAU_MODE=mock` |
| `node e2e/e2e-kyc.mjs` | 17-step KYC test (needs `VERIFY_EDGE_MODE=mock` on the backend). Behind the nginx proxy, leave ~1 minute between suites: login is rate-limited to 10/min per IP |

## Structure

```
src/
  services/apiClient.js     axios + envelope unwrapping + silent token refresh + ApiError
  services/format.js        ₹ formatting (en-IN), IST date/time, labels
  context/AuthContext.jsx   session + can(...permissions)
  hooks/useAsync.js         {data, error, loading, reload}
  components/ui/            Button, Card, Alert, Modal, Loader, EmptyState, Pagination, PageHeader
  components/forms/         FormField (label + input/select + server error)
  features/
    auth/                   login, change password, session storage
    layout/                 AppLayout, Sidebar (+ mobile drawer), Header, RequireAuth, navigation.js
    dashboard/              pipeline tiles + recent applications
    los/applications/       pages/, components/, services/, constants/statuses.js
    los/kyc/                KycPanel, BankDetailsModal, ReviewModal, kycService, check labels
    los/credit/             CreditPanel (consent, bureau, obligations, collateral, eligibility, scorecard)
    los/documents/          DocumentsPanel (checklist, upload, verify/reject, download), documentService
    tools/                  EMI calculator
```

## Conventions

* **One feature = one folder** with `pages/`, `components/`, `services/`, `constants/`.
* **Colours only via `brand-*` tokens**, never raw hex in components.
* **File transfer:** `api.upload(url, formData)` (multipart; never post FormData with the JSON header) and
  `api.download(url)` (authenticated Blob download; documents have no public URLs).
* **API calls only through `services/*Service.js`** using `api.get/post/put/delete` (returns `data`
  from the envelope; failures throw `ApiError` with `code`, `message`, `fieldErrors()`, `traceId`).
* **Server is the authority.** `can(...)` and `RequireAuth anyOf` only hide UI; the API re-checks.
  Field errors from the server (`errors[].field`, e.g. `primaryApplicant.pan`) are shown under fields.
* **Add a menu item** in `features/layout/navigation.js` with the permissions that should see it.
* **Add a page:** create it under its feature, add the route in `App.jsx` wrapped in `RequireAuth`.

## Configuration

`VITE_API_BASE_URL` (build time) — default `/api/v1`. Keep the default when UI and API share a domain
(production setup). See `.env.example`.

## Deployment

`Dockerfile` builds a non-root nginx image (port 8080) with SPA routing, long-cache hashed assets,
no-cache `index.html` and a strict Content-Security-Policy. The production stack, TLS and routing live
in the backend repo under `deploy/` — see its `docs/DEPLOYMENT.md`.

## Known follow-ups

Admin screens (users, branches, products) · React Router v7 upgrade (moderate advisory in v6) ·
LMS screens as backend phases land.
