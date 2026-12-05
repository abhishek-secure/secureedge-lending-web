import { MessageSquare, PauseCircle, PhoneCall, Send } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Loader from '../../components/ui/Loader'
import { useAuth } from '../../context/AuthContext'
import { useAsync } from '../../hooks/useAsync'
import { formatDate, formatDateTime, formatInr, humanize } from '../../services/format'
import { channelLabel, dispatchMessages, loanCommunication, pauseCommunication, resolvePause, updatePreferences } from './communicationService'

const STATUS_TONE = {
  SENT: 'bg-brand-blueSoft text-brand-blue', DELIVERED: 'bg-brand-greenSoft text-brand-green', READ: 'bg-brand-greenSoft text-brand-green',
  REPLIED: 'bg-brand-greenSoft text-brand-green', QUEUED: 'bg-brand-bg text-brand-slate', SUPPRESSED: 'bg-brand-orangeSoft text-brand-orange',
  EXPIRED: 'bg-brand-bg text-brand-dim', FAILED: 'bg-brand-redSoft text-brand-redDark',
}
const LANGUAGES = [['en', 'English'], ['hi', 'Hindi'], ['bn', 'Bengali'], ['mr', 'Marathi'], ['ta', 'Tamil'], ['te', 'Telugu'],
  ['kn', 'Kannada'], ['ml', 'Malayalam'], ['gu', 'Gujarati'], ['pa', 'Punjabi'], ['or', 'Odia'], ['as', 'Assamese']]

/**
 * Blueprint 16.4 - 16.5 on one loan: every message / call / bot conversation, the borrower's preferences and consents,
 * and pauses (dispute, complaint, "talk to a human") that stop automated collection until resolved.
 */
function CommunicationTab({ loanId }) {
  const { can } = useAuth()
  const view = useAsync(() => loanCommunication(loanId), [loanId])
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)
  const [pause, setPause] = useState({ reason: 'DISPUTE', remarks: '', until: '' })
  const [optInSource, setOptInSource] = useState('BRANCH_FORM')
  const [section, setSection] = useState('Messages')
  if (view.loading && !view.data) return <Loader />
  if (view.error) return <div className="p-4"><Alert error={view.error} /></div>
  const d = view.data
  const p = d.preferences
  const manage = can('COMMUNICATION:MANAGE')
  const run = async (fn, msg) => {
    setError(null)
    try { await fn(); view.setData(await loanCommunication(loanId)); setNotice(msg) } catch (e) { setError(e) }
  }
  const pref = (change, msg) => run(() => updatePreferences(loanId, change), msg)
  return (
    <div className="p-4" data-testid="communication-tab">
      {notice && <div className="mb-3"><Alert tone="success">{notice}</Alert></div>}
      {error && <div className="mb-3"><Alert error={error} /></div>}
      {d.activePause && (
        <div className="mb-3"><Alert tone="info">Automated reminders and bot calls are paused ({humanize(d.activePause)}). Transactional
          alerts continue; human follow-up is not blocked.</Alert></div>
      )}

      <div className="mb-4 grid gap-3 lg:grid-cols-2">
        <div className="se-card p-4" data-testid="preferences">
          <p className="mb-2 text-[13px] font-bold">Preferences and consents</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
            <dt className="text-brand-dim">WhatsApp</dt><dd>{p.whatsappOptIn ? 'Opted in' : 'Not opted in'}
              {p.whatsappSessionUntil && <span className="text-brand-dim"> · session open till {formatDateTime(p.whatsappSessionUntil)}</span>}</dd>
            <dt className="text-brand-dim">Automated calls</dt><dd>{p.voiceBotOptOut ? 'Stopped by the borrower' : 'Allowed'}</dd>
            <dt className="text-brand-dim">Non-essential e-mail</dt><dd>{p.emailOptOut ? 'Unsubscribed' : 'Subscribed'}</dd>
            <dt className="text-brand-dim">AI processing (DPDP)</dt><dd>{p.aiConsent ? 'Consent given' : 'No consent'}</dd>
            <dt className="text-brand-dim">Language</dt><dd>{LANGUAGES.find(([c]) => c === p.language)?.[1] ?? p.language}</dd>
            <dt className="text-brand-dim">Mobile app</dt><dd>{p.pushRegistered ? 'Registered for push' : 'Not registered'}</dd>
          </dl>
          {manage && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              {!p.whatsappOptIn ? (
                <>
                  <FormField label="Opt-in source" name="optInSource" as="select" value={optInSource} onChange={(e) => setOptInSource(e.target.value)}
                    options={[{ code: 'BRANCH_FORM', label: 'Signed branch form' }, { code: 'APP', label: 'Mobile app' },
                      { code: 'WHATSAPP_REPLY', label: 'WhatsApp reply' }, { code: 'CALL_RECORDED', label: 'Recorded call' }]} />
                  <Button size="sm" onClick={() => pref({ whatsappOptIn: true, optInSource }, 'WhatsApp opt-in recorded.')}>Record WhatsApp opt-in</Button>
                </>
              ) : <Button size="sm" variant="secondary" onClick={() => pref({ whatsappOptIn: false }, 'WhatsApp opt-out recorded.')}>WhatsApp opt-out</Button>}
              <Button size="sm" variant="secondary" onClick={() => pref({ voiceBotOptOut: !p.voiceBotOptOut },
                p.voiceBotOptOut ? 'Automated calls allowed again.' : 'Automated calls stopped.')}>
                {p.voiceBotOptOut ? 'Allow automated calls' : 'Stop automated calls'}</Button>
              <Button size="sm" variant="secondary" onClick={() => pref({ aiConsent: !p.aiConsent },
                p.aiConsent ? 'AI consent withdrawn.' : 'AI consent recorded.')}>{p.aiConsent ? 'Withdraw AI consent' : 'Record AI consent'}</Button>
              <FormField label="Language" name="lang" as="select" value={p.language}
                onChange={(e) => pref({ language: e.target.value }, 'Language updated.')}
                options={LANGUAGES.map(([code, label]) => ({ code, label }))} />
            </div>
          )}
        </div>

        <div className="se-card p-4" data-testid="pauses">
          <p className="mb-2 flex items-center gap-2 text-[13px] font-bold"><PauseCircle size={16} />Pauses</p>
          {(d.pauses ?? []).length === 0 && <p className="text-[12.5px] text-brand-dim">No pause recorded.</p>}
          <ul className="space-y-2 text-[12.5px]">
            {(d.pauses ?? []).slice(0, 6).map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2">
                <b>{humanize(x.reason)}</b><span className="text-brand-dim">{formatDateTime(x.paused_at)}</span>
                {x.paused_until && <span className="text-brand-dim">until {formatDate(x.paused_until)}</span>}
                <span className={x.status === 'ACTIVE' ? 'font-semibold text-brand-orange' : 'text-brand-dim'}>{humanize(x.status)}</span>
                {x.remarks && <span className="w-full text-brand-slate">{x.remarks}</span>}
                {x.resolution && <span className="w-full text-brand-dim">Resolved: {x.resolution}</span>}
                {manage && x.status === 'ACTIVE' && (
                  <Button size="sm" variant="secondary" onClick={() => {
                    const r = window.prompt('Resolution (what was checked / agreed with the borrower)')
                    if (r && r.trim().length >= 5) run(() => resolvePause(loanId, x.id, r.trim()), 'Pause resolved - automated journey resumes.')
                  }}>Resolve</Button>
                )}
              </li>
            ))}
          </ul>
          {manage && (
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <FormField label="Reason" name="pauseReason" as="select" value={pause.reason} onChange={(e) => setPause({ ...pause, reason: e.target.value })}
                options={['DISPUTE', 'COMPLAINT', 'HUMAN_REQUESTED', 'OTHER'].map((c) => ({ code: c, label: humanize(c) }))} />
              <FormField label="Until (optional)" name="pauseUntil" type="date" value={pause.until} onChange={(e) => setPause({ ...pause, until: e.target.value })} />
              <FormField label="Remarks" name="pauseRemarks" value={pause.remarks} onChange={(e) => setPause({ ...pause, remarks: e.target.value })} />
              <div className="sm:col-span-3">
                <Button size="sm" icon={PauseCircle} disabled={pause.remarks.trim().length < 5}
                  onClick={() => run(() => pauseCommunication(loanId, { reason: pause.reason, remarks: pause.remarks.trim(), until: pause.until || null }),
                    'Automated collection paused.').then(() => setPause({ reason: 'DISPUTE', remarks: '', until: '' }))}>Pause automated collection</Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mb-2 flex items-center gap-1 border-b border-brand-border">
        {[['Messages', MessageSquare], ['Calls', PhoneCall], ['Conversations', MessageSquare], ['Payment links', Send]].map(([t, Icon]) => (
          <button key={t} type="button" onClick={() => setSection(t)}
            className={`flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold ${section === t ? 'border-b-2 border-brand-red text-brand-red' : 'text-brand-slate'}`}>
            <Icon size={14} />{t}</button>
        ))}
        {manage && <Button className="ml-auto" size="sm" variant="secondary" icon={Send}
          onClick={() => run(async () => { const r = await dispatchMessages(); setNotice(`${r.sent} message(s) sent.`) }, null)}>Send due messages</Button>}
      </div>

      {section === 'Messages' && (
        <Table rows={d.messages} empty="No messages yet." testId="com-messages"
          head={['Created / sent', 'Channel', 'Template', 'Category', 'Status', 'To', 'Content']}
          row={(m) => [<>{formatDate(m.send_on)}{m.sent_at && <div className="text-brand-dim">{formatDateTime(m.sent_at)}</div>}</>,
            channelLabel(m.channel), m.template_code, humanize(m.category),
            <><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[m.status] ?? ''}`}>{humanize(m.status)}</span>
              {m.status_reason && <div className="mt-0.5 text-[11px] text-brand-dim">{humanize(m.status_reason)}</div>}</>,
            m.dest_masked ?? '—', <span className="whitespace-pre-line">{m.content_masked ?? '—'}{m.reply && <div className="text-brand-blue">Reply: {m.reply}</div>}</span>]} />
      )}
      {section === 'Calls' && (
        <Table rows={d.calls} empty="No calls yet." testId="com-calls"
          head={['Started', 'Agent', 'Script', 'Status', 'Outcome', 'Promise', 'Recording', 'Conduct']}
          row={(c) => [formatDateTime(c.start_at), c.agent_type === 'AI' ? 'Voice bot' : `Agent #${c.agent_id ?? '—'}`,
            c.script_code ? `${c.script_code} v${c.script_version}` : '—', humanize(c.status), c.outcome ? humanize(c.outcome) : '—',
            c.ptp_date ? `${formatInr(c.ptp_amount)} on ${formatDate(c.ptp_date)}` : '—',
            c.recorded ? `Kept till ${formatDate(c.retain_until)}` : '—',
            c.compliance_flags ? <span className="font-semibold text-brand-redDark">{c.compliance_flags}</span> : 'OK']} />
      )}
      {section === 'Conversations' && (
        <Table rows={d.conversations} empty="No bot conversations yet." testId="com-conversations"
          head={['At', 'Direction', 'Text', 'Intent', 'Handled by']}
          row={(c) => [formatDateTime(c.at), c.direction === 'IN' ? 'Customer' : 'Bank', c.text_masked, c.intent ? humanize(c.intent) : '—',
            c.handled_by ?? '—']} />
      )}
      {section === 'Payment links' && (
        <Table rows={d.paymentLinks} empty="No payment links yet." testId="com-links"
          head={['Created', 'Amount', 'Status', 'Expires', 'Receipt']}
          row={(l) => [formatDateTime(l.created_at), formatInr(l.amount), humanize(l.status), formatDate(l.expires_on), l.receipt_no ?? '—']} />
      )}
    </div>
  )
}

function Table({ rows, head, row, empty, testId }) {
  if (!rows?.length) return <p className="p-3 text-[12.5px] text-brand-dim">{empty}</p>
  return (
    <div className="max-h-[480px] overflow-auto">
      <table className="se-table w-full text-[12.5px]" data-testid={testId}>
        <thead className="sticky top-0 bg-brand-bg"><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-brand-border">
          {rows.map((r, i) => <tr key={r.id ?? r.link_id ?? i}>{row(r).map((c, k) => <td key={k} className="align-top">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

export default CommunicationTab
