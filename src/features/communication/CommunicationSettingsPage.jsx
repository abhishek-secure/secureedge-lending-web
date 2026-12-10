import { FileCheck2, Plus, Route, Timer } from 'lucide-react'
import { useState } from 'react'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Loader from '../../components/ui/Loader'
import PageHeader from '../../components/ui/PageHeader'
import { useAuth } from '../../context/AuthContext'
import { useAsync } from '../../hooks/useAsync'
import { humanize } from '../../services/format'
import AddJourneyStepModal from './AddJourneyStepModal'
import { approveScript, channelLabel, journeys, rejectScript, scripts, submitScript, updateCap, updateStep } from './communicationService'

const when = (s) => {
  if (s.trigger === 'DUE_MINUS_N') return `Due − ${s.offset_days}`
  if (s.trigger === 'DPD') return `DPD ${s.dpd_from}${s.dpd_to >= 100000 ? '+' : `–${s.dpd_to}`}`
  return `${humanize(s.trigger)}${s.offset_days ? ` + ${s.offset_days}d` : ''}`
}

/**
 * Blueprint 16.4 / 16.5 / 16.7: the reminder and collection journey, per-customer frequency caps and voice-bot scripts
 * (versioned, maker-checker). The server rejects any change that breaks a guardrail (hours, 90+ DPD, grievance officer).
 */
function CommunicationSettingsPage() {
  const { can, user } = useAuth()
  const cfg = useAsync(() => journeys(), [])
  const scr = useAsync(() => scripts(), [])
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)
  const [edit, setEdit] = useState(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ code: 'OVERDUE_CALL', language: 'en', purpose: 'RECOVERY', body: '{disclosure} ' })
  if (cfg.loading && !cfg.data) return <Loader />
  if (cfg.error) return <Alert error={cfg.error} />
  const run = async (fn, msg) => {
    setError(null)
    try { await fn(); cfg.setData(await journeys()); scr.setData(await scripts()); setNotice(msg); return true } catch (e) { setError(e); return false }
  }
  const editable = can('COMMUNICATION:CONFIG')
  return (
    <>
      <PageHeader title="Communication" subtitle="Reminder and collection journeys · calls and reminders only 08:00–19:00 · no bot calls beyond 90 DPD" />
      {notice && <div className="mb-3"><Alert tone="success">{notice}</Alert></div>}
      {error && <div className="mb-3"><Alert error={error} /></div>}

      <Card className="mb-4" title={<span className="flex items-center gap-2"><Route size={17} />Journey steps</span>} bodyClassName="p-0"
        actions={editable && <Button size="sm" icon={Plus} onClick={() => { setNotice(null); setError(null); setAdding(true) }}>Add step</Button>}>
        <div className="overflow-x-auto">
          <table className="se-table w-full text-[12.5px]" data-testid="journey-steps">
            <thead className="bg-brand-bg/60"><tr><th>When</th><th>Channel</th><th>Template / script</th>
              <th>Hours</th><th>Repeat</th><th>Fallback</th><th>AI</th><th>Active</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {cfg.data.steps.map((s) => (
                <tr key={s.id} className={s.active ? '' : 'opacity-50'}>
                  <td className="whitespace-nowrap font-semibold">{when(s)}
                    {s.condition !== 'ALWAYS' && <div className="text-[11px] font-normal text-brand-dim">if {humanize(s.condition).toLowerCase()}</div>}</td>
                  <td className="whitespace-nowrap">{channelLabel(s.channel)}</td>
                  <td>{s.template_code}<div className="text-[11px] text-brand-dim">{humanize(s.category)}{!s.mandatory && ' · unsubscribable'}</div></td>
                  <td>{edit?.id === s.id
                    ? <span className="flex gap-1"><input className="se-input w-20" value={edit.hoursFrom} onChange={(e) => setEdit({ ...edit, hoursFrom: e.target.value })} />
                      <input className="se-input w-20" value={edit.hoursTo} onChange={(e) => setEdit({ ...edit, hoursTo: e.target.value })} /></span>
                    : `${s.hours_from}–${s.hours_to}`}</td>
                  <td>{s.trigger !== 'DPD' ? '—' : edit?.id === s.id
                    ? <input className="se-input w-16" type="number" min="0" value={edit.frequencyCap} onChange={(e) => setEdit({ ...edit, frequencyCap: e.target.value })} />
                    : s.frequency_cap ? `every ${s.frequency_cap}d` : 'once'}</td>
                  <td>{s.fallback_channel ? channelLabel(s.fallback_channel) : '—'}</td>
                  <td>{s.ai_enabled ? 'Yes' : '—'}</td>
                  <td>{editable
                    ? <input type="checkbox" checked={s.active} aria-label={`active ${s.step_no}`}
                      onChange={() => run(() => updateStep(s.id, { active: !s.active }), `Step ${s.step_no} ${s.active ? 'switched off' : 'switched on'}.`)} />
                    : s.active ? 'Yes' : 'No'}</td>
                  <td className="whitespace-nowrap">{editable && (edit?.id === s.id
                    ? <><Button size="sm" onClick={async () => {
                      const ok = await run(() => updateStep(s.id, { hoursFrom: edit.hoursFrom, hoursTo: edit.hoursTo,
                        frequencyCap: s.trigger === 'DPD' ? Number(edit.frequencyCap) : undefined }), `Step ${s.step_no} updated.`)
                      if (ok) setEdit(null)
                    }}>Save</Button> <Button size="sm" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button></>
                    : <Button size="sm" variant="secondary" onClick={() => setEdit({ id: s.id, hoursFrom: s.hours_from, hoursTo: s.hours_to,
                      frequencyCap: s.frequency_cap })}>Edit</Button>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title={<span className="flex items-center gap-2"><Timer size={17} />Frequency caps per customer</span>}>
          <p className="mb-2 text-[12px] text-brand-dim">Transactional alerts (disbursal, closure) are not counted.</p>
          <table className="se-table w-full text-[12.5px]" data-testid="caps">
            <thead><tr><th>Channel</th><th>Per day</th><th>Per 7 days</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {cfg.data.frequencyCaps.map((c) => <CapRow key={c.channel} cap={c} editable={editable}
                onSave={(d, w) => run(() => updateCap(c.channel, d, w), `${channelLabel(c.channel)} cap updated.`)} />)}
            </tbody>
          </table>
        </Card>

        <Card title={<span className="flex items-center gap-2"><FileCheck2 size={17} />Voice-bot scripts</span>} bodyClassName="p-0">
          <ul className="divide-y divide-brand-border text-[12.5px]" data-testid="scripts">
            {(scr.data ?? []).map((s) => (
              <li key={s.id} className="px-5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <b>{s.code}</b><span>v{s.version} · {s.language} · {humanize(s.purpose)}</span>
                  <span className={s.status === 'APPROVED' ? 'font-semibold text-brand-green' : s.status === 'PENDING' ? 'font-semibold text-brand-orange' : 'text-brand-dim'}>
                    {humanize(s.status)}</span>
                  {editable && s.status === 'PENDING' && s.maker_id !== user?.id && (
                    <span className="ml-auto flex gap-2">
                      <Button size="sm" onClick={() => run(() => approveScript(s.id), `${s.code} v${s.version} approved and live.`)}>Approve</Button>
                      <Button size="sm" variant="secondary" onClick={() => {
                        const r = window.prompt('Why is this script rejected?')
                        if (r && r.trim()) run(() => rejectScript(s.id, r.trim()), 'Script rejected.')
                      }}>Reject</Button>
                    </span>
                  )}
                  {s.status === 'PENDING' && s.maker_id === user?.id && <span className="ml-auto text-brand-dim">Waiting for another administrator</span>}
                </div>
                <p className="mt-1 text-brand-slate">{s.body}</p>
              </li>
            ))}
          </ul>
          {editable && (
            <div className="border-t border-brand-border p-4">
              <p className="mb-2 text-[12px] text-brand-dim">A new version must start with {'{disclosure}'}, offer {'{optOut}'}, and recovery scripts must give
                the {'{grievance}'} officer. Threats, third-party contact and abusive words are refused.</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <FormField label="Code" name="scriptCode" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
                <FormField label="Language" name="scriptLang" value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} />
                <FormField label="Purpose" name="scriptPurpose" as="select" value={draft.purpose} onChange={(e) => setDraft({ ...draft, purpose: e.target.value })}
                  options={[{ code: 'REMINDER', label: 'Reminder' }, { code: 'RECOVERY', label: 'Recovery' }]} />
              </div>
              <label htmlFor="f-scriptBody" className="mb-1.5 mt-2 block text-[12.5px] font-semibold">Script</label>
              <textarea id="f-scriptBody" className="se-input min-h-[90px]" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              <Button className="mt-2" size="sm" disabled={draft.body.trim().length < 20}
                onClick={() => run(() => submitScript(draft), 'Script submitted for approval.')}>Submit for approval</Button>
            </div>
          )}
        </Card>
      </div>
      {adding && (
        <AddJourneyStepModal config={cfg.data} scripts={scr.data ?? []} onClose={() => setAdding(false)}
          onSaved={async (msg) => { setAdding(false); cfg.setData(await journeys()); setNotice(msg) }} />
      )}
    </>
  )
}

function CapRow({ cap, editable, onSave }) {
  const [d, setD] = useState(cap.per_day)
  const [w, setW] = useState(cap.per_week)
  const changed = Number(d) !== cap.per_day || Number(w) !== cap.per_week
  return (
    <tr>
      <td className="font-semibold">{channelLabel(cap.channel)}</td>
      <td>{editable ? <input className="se-input w-16" type="number" min="1" value={d} onChange={(e) => setD(e.target.value)} /> : cap.per_day}</td>
      <td>{editable ? <input className="se-input w-16" type="number" min="1" value={w} onChange={(e) => setW(e.target.value)} /> : cap.per_week}</td>
      <td>{editable && changed && <Button size="sm" onClick={() => onSave(Number(d), Number(w))}>Save</Button>}</td>
    </tr>
  )
}

export default CommunicationSettingsPage
