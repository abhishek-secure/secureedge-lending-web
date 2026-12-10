import { Download, FileSignature, KeyRound, Landmark, Languages, ScrollText } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDateTime, formatInr, humanize } from '../../../services/format'
import { acceptKfs, downloadDoc, getDocumentation, getLanguage, setLanguage, initiateEsign, markKfsShown, registerMandate, regenerateDocs,
  sendKfsOtp, simulateEsign } from './docService'

const MANDATE_LABELS = { ENACH: 'e-NACH', UPI_AUTOPAY: 'UPI AutoPay' }
const DOC_LABELS = { SANCTION_LETTER: 'Sanction letter', KFS: 'Key Fact Statement', KFS_LOCAL: 'Key Fact Statement (Hindi)',
  LOAN_AGREEMENT: 'Loan agreement', DP_NOTE: 'DP note', SCHEDULE_OF_CHARGES: 'Schedule of charges', SIGNED_AGREEMENT: 'Signed loan agreement' }
const LANGUAGES = [{ code: 'en', label: 'English' }, { code: 'hi', label: 'Hindi (हिन्दी)' }]
const languageLabel = (code) => LANGUAGES.find((l) => l.code === code)?.label ?? code

/**
 * Customer's language for the KFS and SMS. Can change until the KFS is accepted; the server then
 * regenerates the un-accepted KFS (English + Hindi copy), so the documents are reloaded.
 */
function LanguageSection({ applicationId, locked, onChanged }) {
  const { can } = useAuth()
  const lang = useAsync(() => getLanguage(applicationId), [applicationId])
  const [choice, setChoice] = useState('')
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(null)

  if (lang.loading && !lang.data) return null
  if (lang.error) return <section className="border-t border-brand-border px-5 py-3"><Alert error={lang.error} /></section>
  const current = lang.data.language
  const editable = !locked && can('LOS_LANGUAGE:SET')
  const picked = choice || current

  const save = async () => {
    setBusy(true); setError(null); setSaved(null)
    try {
      const r = await setLanguage(applicationId, picked, remarks.trim())
      lang.setData(r); setChoice(''); setRemarks('')
      setSaved(r.regenerated ? 'Language saved. The KFS was regenerated in the new language.' : 'Language saved.')
      onChanged()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <section className="border-t border-brand-border px-5 py-4 text-[12.5px]" data-testid="language">
      <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand-slate"><Languages size={15} />Customer&apos;s language</h3>
      <p className="mb-2">KFS and SMS in <b>{languageLabel(current)}</b>
        {!lang.data.explicit && <span className="text-brand-dim"> (default, not chosen yet)</span>}
        {lang.data.explicit && lang.data.updatedAt && <span className="text-brand-dim"> · set {formatDateTime(lang.data.updatedAt)}</span>}
        {lang.data.remarks && <span className="text-brand-dim"> · {lang.data.remarks}</span>}</p>
      {locked && <p className="text-brand-dim">Locked: the customer has accepted the KFS.</p>}
      {editable && (
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Language" name="language" as="select" options={LANGUAGES} placeholder="Select language" value={picked}
            onChange={(e) => setChoice(e.target.value)} />
          <FormField label="Remarks" name="languageRemarks" maxLength={200} placeholder="Optional, e.g. customer reads Hindi"
            value={remarks} onChange={(e) => setRemarks(e.target.value)} className="min-w-[240px] flex-1" />
          <Button size="sm" loading={busy} disabled={picked === current && lang.data.explicit} onClick={save}>Save language</Button>
        </div>
      )}
      {saved && <div className="mt-2"><Alert tone="success">{saved}</Alert></div>}
      {error && <div className="mt-2"><Alert error={error} /></div>}
    </section>
  )
}

/**
 * LOS stage 7: KFS shown → OTP acceptance (time / IP / device) → eSign of the agreement → mandate.
 * RBI: the KFS must be accepted before the agreement is signed - the server enforces it.
 */
function DocumentationPanel({ applicationId, onStageChange }) {
  const doc = useAsync(() => getDocumentation(applicationId), [applicationId])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [esign, setEsign] = useState(null)
  const [mandateType, setMandateType] = useState('ENACH')

  if (doc.loading && !doc.data) return <Card title="Documentation"><Loader /></Card>
  if (doc.error) return <Card title="Documentation"><Alert error={doc.error} /></Card>
  const d = doc.data
  const k = d.kfs
  const a = d.actions
  const act = async (key, fn, after) => {
    setBusy(key); setError(null)
    try { const r = await fn(); if (r?.applicationId) doc.setData(r); if (after) await after(r) } catch (e) { setError(e) } finally { setBusy(null) }
  }

  return (
    <Card title={<span className="flex items-center gap-2"><ScrollText size={18} className="text-brand-red" />Documentation &amp; KFS</span>}
      actions={a.canGenerate && <Button size="sm" variant="secondary" loading={busy === 'gen'} onClick={() => act('gen', () => regenerateDocs(applicationId))}>Generate documents</Button>}
      bodyClassName="p-0">
      {error && <div className="px-5 pt-4"><Alert error={error} /></div>}
      {!k ? <p className="px-5 py-4 text-[12.5px] text-brand-dim">Documents are being generated from the sanction… refresh in a moment.</p> : (
        <>
          <section className="grid gap-4 px-5 py-4 sm:grid-cols-4" data-testid="kfs-figures">
            {[['Net disbursed', formatInr(k.netDisbursed)], ['Total interest', formatInr(k.totalInterest)],
              ['Total payable', formatInr(k.totalPayable)], ['APR', `${Number(k.apr).toFixed(2)}%`]].map(([l, v]) => (
              <div key={l} className="rounded-lg bg-brand-bg px-3 py-2.5"><p className="text-[11.5px] text-brand-dim">{l}</p><p className="text-[16px] font-bold">{v}</p></div>
            ))}
          </section>
          <LanguageSection applicationId={applicationId} locked={Boolean(k.acceptedAt)} onChanged={doc.reload} />
          <section className="border-t border-brand-border px-5 py-3">
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[12.5px]">
              {d.documents.map((x) => (
                <li key={x.id}><button type="button" className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline"
                  onClick={() => downloadDoc(applicationId, x.id, x.fileName).catch(setError)}><Download size={13} />{DOC_LABELS[x.docType] ?? x.docType}</button></li>
              ))}
            </ul>
          </section>

          <section className="border-t border-brand-border px-5 py-4" data-testid="kfs-acceptance">
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand-slate"><KeyRound size={15} />Customer acceptance of KFS</h3>
            {k.acceptedAt ? (
              <p className="text-[12.5px]"><span className="rounded bg-brand-greenSoft px-2 py-0.5 font-semibold text-brand-green">Accepted</span>{' '}
                {formatDateTime(k.acceptedAt)} · IP {k.acceptIp} · {k.acceptDevice}</p>
            ) : a.canAcceptKfs ? (
              <div className="space-y-3 text-[12.5px]">
                <p>1. Walk the customer through the KFS (APR, all-in cost, {d.coolingOffDays}-day cooling-off).{' '}
                  {k.shownAt ? <span className="text-brand-green">Shown {formatDateTime(k.shownAt)}</span> : (
                    <Button size="sm" variant="secondary" loading={busy === 'shown'} onClick={() => act('shown', async () => {
                      await downloadDoc(applicationId, k.kfsDocId, 'KFS.pdf').catch(() => {})
                      if (k.kfsLocalDocId) await downloadDoc(applicationId, k.kfsLocalDocId, 'KFS-Hindi.pdf').catch(() => {})
                      return markKfsShown(applicationId)
                    })}>Open KFS for the customer</Button>)}
                </p>
                <p>2. Send an OTP to the customer&apos;s registered mobile:{' '}
                  <Button size="sm" variant="secondary" disabled={!k.shownAt} loading={busy === 'otp'}
                    onClick={() => act('otp', () => sendKfsOtp(applicationId), () => setOtpSent(true))}>{otpSent ? 'Resend OTP' : 'Send OTP'}</Button></p>
                {otpSent && (
                  <div className="flex items-end gap-2">
                    <FormField label="3. OTP told by the customer" name="kfsOtp" inputMode="numeric" maxLength={6} value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
                    <Button loading={busy === 'accept'} disabled={otp.length !== 6} onClick={() => act('accept', () => acceptKfs(applicationId, otp),
                      () => onStageChange('KFS accepted by the customer. Agreement ready for eSign.'))}>Record acceptance</Button>
                  </div>
                )}
              </div>
            ) : <p className="text-[12.5px] text-brand-dim">Awaiting customer acceptance.</p>}
          </section>

          {(d.esign || a.canEsign) && (
            <section className="border-t border-brand-border px-5 py-4 text-[12.5px]" data-testid="esign">
              <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand-slate"><FileSignature size={15} />Agreement eSign</h3>
              {d.esign && <p>Transaction <span className="font-mono">{d.esign.txnId}</span> · <b>{humanize(d.esign.status)}</b>
                {d.esign.status === 'INITIATED' && <> · expires {formatDateTime(d.esign.expiresAt)}</>}</p>}
              {a.canEsign && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" loading={busy === 'esign'} onClick={() => act('esign', () => initiateEsign(applicationId), (r) => setEsign(r))}>
                    {d.esign ? 'Restart eSign' : 'Send agreement for Aadhaar eSign'}</Button>
                  {(esign?.redirectUrl ?? '').startsWith('/mock-esign/') && (
                    <Button size="sm" variant="secondary" loading={busy === 'sim'} onClick={() => act('sim', () => simulateEsign(esign.transactionId),
                      () => onStageChange('Agreement eSigned. Pre-disbursal checks can start.'))}>Simulate customer signing (mock ASP)</Button>
                  )}
                </div>
              )}
            </section>
          )}

          {(d.mandate || a.canRegisterMandate) && (
            <section className="border-t border-brand-border px-5 py-4 text-[12.5px]" data-testid="mandate">
              <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand-slate"><Landmark size={15} />Repayment mandate</h3>
              {d.mandate && <p>{MANDATE_LABELS[d.mandate.type] ?? d.mandate.type} · <b>{humanize(d.mandate.status)}</b> · UMRN <span className="font-mono">{d.mandate.umrn ?? '-'}</span> ·
                account {d.mandate.accountMasked} {d.mandate.ifsc} · max {formatInr(d.mandate.maxAmount)}{d.mandate.message && ` · ${d.mandate.message}`}</p>}
              {a.canRegisterMandate && (
                <div className="mt-2 flex items-end gap-2">
                  <FormField label="Mandate type" name="mandateType" as="select" value={mandateType} onChange={(e) => setMandateType(e.target.value)}
                    options={[{ code: 'ENACH', label: 'e-NACH' }, { code: 'UPI_AUTOPAY', label: 'UPI AutoPay' }]} />
                  <Button size="sm" loading={busy === 'mandate'} onClick={() => act('mandate', () => registerMandate(applicationId, { type: mandateType }))}>Register on verified account</Button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </Card>
  )
}

export default DocumentationPanel
