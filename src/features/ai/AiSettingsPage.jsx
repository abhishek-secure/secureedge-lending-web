import { Bot, Power, ShieldAlert } from 'lucide-react'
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
import { aiFeatures, aiMonitoring, aiPendingChanges, approveAiChange, requestAiChange, setKillSwitch } from './aiService'

const MODES = ['OFF', 'SHADOW', 'ASSIST', 'AUTO']
const today = () => new Date().toISOString().slice(0, 10)

/** Blueprint 16.1: switches per feature and scope, maker-checker changes, kill switch, monitoring. */
function AiSettingsPage() {
  const { can } = useAuth()
  const features = useAsync(() => aiFeatures(), [])
  const pending = useAsync(() => aiPendingChanges(), [])
  const mon = useAsync(() => aiMonitoring(), [])
  const [form, setForm] = useState(null)
  const [kill, setKill] = useState('')
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)
  if (features.loading && !features.data) return <Loader />
  const killed = mon.data?.killSwitch?.kill_switch
  const refresh = async (msg) => {
    features.setData(await aiFeatures()); pending.setData(await aiPendingChanges()); mon.setData(await aiMonitoring()); setNotice(msg)
  }
  const run = async (fn, msg) => { setError(null); try { await fn(); await refresh(msg) } catch (e) { setError(e) } }
  const stats = Object.fromEntries((mon.data?.features ?? []).map((f) => [f.feature_code, f]))
  return (
    <>
      <PageHeader title="AI settings" subtitle="Every feature is OFF until switched on here; humans always make credit decisions" />
      {notice && <div className="mb-3"><Alert tone="success">{notice}</Alert></div>}
      {error && <div className="mb-3"><Alert error={error} /></div>}

      <Card className="mb-4" title={<span className="flex items-center gap-2"><Power size={17} className={killed ? 'text-brand-redDark' : 'text-brand-green'} />
        Kill switch: {killed ? 'ON - all AI is off' : 'off'}</span>}>
        {mon.data?.killSwitch?.reason && <p className="mb-2 text-[12.5px] text-brand-slate">Last change: {mon.data.killSwitch.reason}</p>}
        {can('AI_CONFIG:UPDATE') && (
          <div className="flex items-end gap-2">
            <FormField label="Reason (audited, operations alerted)" name="killReason" value={kill} onChange={(e) => setKill(e.target.value)} />
            <Button variant={killed ? 'secondary' : 'danger'} icon={ShieldAlert} disabled={kill.trim().length < 10}
              onClick={() => run(() => setKillSwitch(!killed, kill.trim()), killed ? 'AI switched back on.' : 'All AI switched OFF.').then(() => setKill(''))}>
              {killed ? 'Turn AI back on' : 'Switch all AI off'}</Button>
          </div>
        )}
      </Card>

      {(pending.data ?? []).length > 0 && (
        <Card className="mb-4" title="Changes waiting for approval" bodyClassName="p-0">
          <ul className="divide-y divide-brand-border" data-testid="ai-pending">
            {pending.data.map((c) => {
              const p = JSON.parse(c.payload)
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[12.5px]">
                  <b>{humanize(c.feature_code)}</b><span>{p.scopeType}{p.scopeId !== '*' && ` ${p.scopeId}`} → <b>{p.mode}</b> (threshold {p.confidenceThreshold ?? 0.9})</span>
                  <span className="text-brand-dim">“{c.reason}”</span>
                  {can('AI_CONFIG:UPDATE') && <Button className="ml-auto" size="sm" onClick={() => run(() => approveAiChange(c.id), 'Change approved and in effect.')}>Approve</Button>}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card title={<span className="flex items-center gap-2"><Bot size={17} />Features</span>} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="se-table w-full" data-testid="ai-features">
            <thead className="bg-brand-bg/60"><tr><th>Feature</th><th>Recommended</th><th>Switches (scope → mode)</th><th className="!text-right">Calls 30d</th><th className="!text-right">Accepted</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-border">
              {features.data.map((f) => {
                const s = stats[f.code]
                return (
                  <tr key={f.code}>
                    <td className="font-semibold">{humanize(f.code)}{f.customerFacing && <span className="ml-1 text-[11px] font-normal text-brand-dim">(customer-facing, consent)</span>}
                      {f.suspendedReason && <div className="text-[11.5px] font-normal text-brand-redDark">Suspended: {f.suspendedReason}</div>}</td>
                    <td>{f.recommendedMode}</td>
                    <td className="text-[12px]">{f.switches.length ? f.switches.map((w, i) => <div key={i}>{w.scope_type}{w.scope_id !== '*' && ` ${w.scope_id}`} → <b>{w.mode}</b></div>) : <span className="text-brand-dim">OFF (default)</span>}</td>
                    <td className="text-right">{s?.calls ?? 0}</td>
                    <td className="text-right">{s ? `${s.accepted}/${s.feedback}` : '—'}</td>
                    <td className="text-right">{can('AI_CONFIG:UPDATE') && <Button size="sm" variant="ghost" onClick={() => setForm({ code: f.code, scopeType: 'GLOBAL', scopeId: '*', mode: 'SHADOW', confidenceThreshold: '0.90', allowedHours: '', reason: '' })}>Change</Button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {form && (
        <Card className="mt-4" title={`Request change: ${humanize(form.code)}`}>
          <p className="mb-3 text-[12px] text-brand-dim">Takes effect when another administrator approves. Start new features in SHADOW and move to ASSIST only after accuracy targets are met (Blueprint 16.8).</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Scope" name="aiScope" as="select" value={form.scopeType} onChange={(e) => setForm({ ...form, scopeType: e.target.value, scopeId: e.target.value === 'GLOBAL' ? '*' : '' })}
              options={['GLOBAL', 'PRODUCT', 'BRANCH', 'CHANNEL'].map((x) => ({ code: x, label: humanize(x) }))} />
            {form.scopeType !== 'GLOBAL' && <FormField label={form.scopeType === 'BRANCH' ? 'Branch id' : form.scopeType === 'PRODUCT' ? 'Product code' : 'Channel (BRANCH / BC / ONLINE)'} name="aiScopeId"
              value={form.scopeId} onChange={(e) => setForm({ ...form, scopeId: e.target.value })} />}
            <FormField label="Mode" name="aiMode" as="select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} options={MODES.map((m) => ({ code: m, label: m }))} />
            <FormField label="Confidence threshold (0-1)" name="aiThreshold" type="number" step="0.01" value={form.confidenceThreshold} onChange={(e) => setForm({ ...form, confidenceThreshold: e.target.value })} />
            <FormField label="Allowed hours (e.g. 08:00-19:00)" name="aiHours" value={form.allowedHours} onChange={(e) => setForm({ ...form, allowedHours: e.target.value })} />
            <FormField label="Reason (min 10 characters)" name="aiReason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <div className="mt-3 flex gap-2">
            <Button disabled={form.reason.trim().length < 10} onClick={() => run(() => requestAiChange(form.code, {
              scopeType: form.scopeType, scopeId: form.scopeId, mode: form.mode, confidenceThreshold: Number(form.confidenceThreshold),
              allowedHours: form.allowedHours || null, effectiveFrom: today() }, form.reason.trim()), 'Change requested - another administrator must approve it.').then(() => setForm(null))}>Request change</Button>
            <Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </Card>
      )}
    </>
  )
}

export default AiSettingsPage
