import { useState } from 'react'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { addStep, channelLabel } from './communicationService'

const opts = (map) => Object.entries(map).map(([code, label]) => ({ code, label }))
const TRIGGERS = {
  DUE_MINUS_N: 'Before the EMI due date', DPD: 'Overdue (DPD range)', BOUNCE: 'EMI bounce', PTP_BROKEN: 'Promise to pay broken',
  DISBURSAL: 'Loan disbursed', CLOSURE: 'Loan closed',
}
const CATEGORIES = { REMINDER: 'Reminder', RECOVERY: 'Recovery', TRANSACTIONAL: 'Transactional (alert)', ENGAGEMENT: 'Engagement' }
const CONDITIONS = { ALWAYS: 'Always', AUTO_DEBIT: 'Only auto-debit (NACH) loans', NOT_AUTO_DEBIT: 'Only loans without auto-debit', HIGH_RISK: 'Only high-risk loans' }
const CHANNELS = ['SMS', 'WHATSAPP', 'EMAIL', 'PUSH', 'VOICE_BOT', 'HUMAN_CALL'].map((c) => ({ code: c, label: channelLabel(c) }))
const CALLS = ['VOICE_BOT', 'HUMAN_CALL']

/** Template codes the backend accepts for a channel, from what the page already loaded. Null = typed in. */
function templateOptions(channel, templates, scripts) {
  if (['WHATSAPP', 'EMAIL', 'PUSH'].includes(channel)) {
    return [...new Set(templates.filter((t) => t.channel === channel && t.approved).map((t) => t.code))].map((c) => ({ code: c, label: c }))
  }
  if (channel === 'VOICE_BOT') {
    return [...new Set(scripts.filter((s) => s.status === 'APPROVED').map((s) => s.code))].map((c) => ({ code: c, label: c }))
  }
  return null
}

function TemplateField({ label, name, channel, value, onChange, templates, scripts, smsCodes, required }) {
  const options = templateOptions(channel, templates, scripts)
  if (options) {
    return (
      <FormField label={label} name={name} as="select" required={required} options={options} value={value} onChange={onChange}
        placeholder={options.length ? 'Select template' : 'No approved template for this channel'}
        hint={channel === 'VOICE_BOT' ? 'Approved voice-bot scripts' : `Approved ${channelLabel(channel)} templates`} />
    )
  }
  return (
    <FormField label={label} name={name} required={required}
      hint={channel === 'SMS' ? 'DLT-registered SMS template code, e.g. EMI_REMINDER' : 'Call-back reason shown to the tele-caller'}>
      <>
        <input id={`f-${name}`} name={name} className="se-input" value={value} autoComplete="off"
          list={channel === 'SMS' ? `${name}-sms` : undefined}
          onChange={(e) => onChange({ target: { value: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') } })} />
        {channel === 'SMS' && <datalist id={`${name}-sms`}>{smsCodes.map((c) => <option key={c} value={c} />)}</datalist>}
      </>
    </FormField>
  )
}

/**
 * Add a step to a reminder / collection journey. The step is saved switched off by default, so it can be
 * checked in the list before it starts sending. The backend enforces the guardrails (hours, 90+ DPD,
 * approved templates, grievance officer) and its messages are shown as they come.
 */
function AddJourneyStepModal({ config, scripts, onClose, onSaved }) {
  const journeyList = config.journeys ?? []
  const nextStepNo = (code) => Math.max(0, ...config.steps.filter((s) => s.journey_code === code).map((s) => s.step_no)) + 1
  const firstJourney = journeyList[0]?.code ?? ''
  const smsCodes = [...new Set(config.steps.flatMap((s) => [s.channel === 'SMS' && s.template_code,
    s.fallback_channel === 'SMS' && s.fallback_template]).filter(Boolean))].sort()

  const [form, setForm] = useState({
    journeyCode: firstJourney, stepNo: String(nextStepNo(firstJourney)), trigger: 'DUE_MINUS_N', offsetDays: '3',
    dpdFrom: '1', dpdTo: '30', frequencyCap: '0', condition: 'ALWAYS', channel: 'SMS', templateCode: '', category: 'REMINDER',
    hoursFrom: '09:00', hoursTo: '19:00', mandatory: true, aiEnabled: false, fallbackChannel: '', fallbackTemplate: '', active: false,
  })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const check = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.checked }))
  const dpd = form.trigger === 'DPD'
  const isCall = CALLS.includes(form.channel)
  const stepTaken = config.steps.some((s) => s.journey_code === form.journeyCode && s.step_no === Number(form.stepNo))
  const incomplete = !form.journeyCode || !form.stepNo || !form.templateCode.trim() || stepTaken
    || (dpd && (!form.dpdFrom || !form.dpdTo)) || (Boolean(form.fallbackChannel) !== Boolean(form.fallbackTemplate.trim()))

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const saved = await addStep({
        journeyCode: form.journeyCode,
        stepNo: Number(form.stepNo),
        trigger: form.trigger,
        offsetDays: dpd ? 0 : Number(form.offsetDays || 0),
        dpdFrom: dpd ? Number(form.dpdFrom) : null,
        dpdTo: dpd ? Number(form.dpdTo) : null,
        condition: form.condition,
        channel: form.channel,
        templateCode: form.templateCode.trim(),
        category: form.category,
        mandatory: form.channel === 'EMAIL' ? form.mandatory : true,
        aiEnabled: form.aiEnabled,
        hoursFrom: form.hoursFrom,
        hoursTo: form.hoursTo,
        frequencyCap: dpd ? Number(form.frequencyCap || 0) : 0,
        fallbackChannel: form.fallbackChannel || null,
        fallbackTemplate: form.fallbackChannel ? form.fallbackTemplate.trim() : null,
        active: form.active,
      })
      onSaved(`Step ${saved?.step_no ?? form.stepNo} added to ${form.journeyCode}${form.active ? '' : ' (switched off: turn it on in the list when ready)'}.`)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title="Add journey step" onClose={onClose} busy={busy} width="max-w-3xl"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={incomplete} onClick={save}>Add step</Button>
      </>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Journey" name="journeyCode" as="select" required value={form.journeyCode}
            options={journeyList.map((j) => ({ code: j.code, label: j.name ? `${j.name} (${j.code})` : j.code }))}
            onChange={(e) => setForm((f) => ({ ...f, journeyCode: e.target.value, stepNo: String(nextStepNo(e.target.value)) }))} />
          <FormField label="Step number" name="stepNo" type="number" min={1} required value={form.stepNo} onChange={set('stepNo')}
            error={stepTaken ? 'This journey already has this step number' : null} hint="Order of the step in the journey" />
          <FormField label="Applies to" name="condition" as="select" required options={opts(CONDITIONS)} value={form.condition} onChange={set('condition')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="When" name="trigger" as="select" required options={opts(TRIGGERS)} value={form.trigger} onChange={set('trigger')} />
          {dpd ? (<>
            <FormField label="DPD from" name="dpdFrom" type="number" min={1} required value={form.dpdFrom} onChange={set('dpdFrom')} />
            <FormField label="DPD to" name="dpdTo" type="number" min={1} required value={form.dpdTo} onChange={set('dpdTo')}
              hint={form.channel === 'VOICE_BOT' ? 'Voice bot: at most 90' : undefined} />
            <FormField label="Repeat every (days)" name="frequencyCap" type="number" min={0} value={form.frequencyCap}
              onChange={set('frequencyCap')} hint="0 = once in the range" />
          </>) : (
            <FormField label={form.trigger === 'DUE_MINUS_N' ? 'Days before due date' : 'Days after the event'} name="offsetDays"
              type="number" min={0} value={form.offsetDays} onChange={set('offsetDays')} hint="0 = same day" />
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Channel" name="channel" as="select" required options={CHANNELS} value={form.channel}
            onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value, templateCode: '',
              category: CALLS.includes(e.target.value) && f.category === 'TRANSACTIONAL' ? 'REMINDER' : f.category }))} />
          <TemplateField label="Template / script" name="templateCode" channel={form.channel} value={form.templateCode}
            onChange={set('templateCode')} templates={config.templates ?? []} scripts={scripts} smsCodes={smsCodes} required />
          <FormField label="Category" name="category" as="select" required value={form.category} onChange={set('category')}
            options={opts(CATEGORIES).filter((c) => !(isCall && c.code === 'TRANSACTIONAL'))}
            hint={form.category === 'RECOVERY' ? 'Recovery messages must name the grievance officer' : undefined} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Send from" name="hoursFrom" type="time" required value={form.hoursFrom} onChange={set('hoursFrom')} />
          <FormField label="Send until" name="hoursTo" type="time" required value={form.hoursTo} onChange={set('hoursTo')}
            hint={isCall || form.category !== 'TRANSACTIONAL' ? 'Calls and reminders only 08:00–19:00' : undefined} />
          <div className="space-y-2 pt-6 text-[13px]">
            {form.channel === 'EMAIL' && (
              <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-brand-red" checked={!form.mandatory}
                onChange={(e) => setForm((f) => ({ ...f, mandatory: !e.target.checked }))} />Customer can unsubscribe</label>
            )}
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-brand-red" checked={form.aiEnabled}
              onChange={check('aiEnabled')} />AI enabled</label>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Fallback channel" name="fallbackChannel" as="select" value={form.fallbackChannel}
            options={CHANNELS.filter((c) => c.code !== 'VOICE_BOT' && c.code !== form.channel)} placeholder="No fallback"
            onChange={(e) => setForm((f) => ({ ...f, fallbackChannel: e.target.value, fallbackTemplate: '' }))}
            hint="Used if the first channel fails" />
          {form.fallbackChannel && (
            <TemplateField label="Fallback template" name="fallbackTemplate" channel={form.fallbackChannel} value={form.fallbackTemplate}
              onChange={set('fallbackTemplate')} templates={config.templates ?? []} scripts={scripts} smsCodes={smsCodes} required />
          )}
        </div>

        <label className="flex items-start gap-2 rounded-lg bg-brand-bg px-4 py-3 text-[13px]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-red" checked={form.active} onChange={check('active')} />
          <span><b>Switch on now.</b> <span className="text-brand-dim">Leave this off to check the step in the list first; an active step
            starts sending to matching customers straight away.</span></span>
        </label>

        <Alert error={error} />
      </div>
    </Modal>
  )
}

export default AddJourneyStepModal
