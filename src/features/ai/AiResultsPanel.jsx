import { Bot, Check, PencilLine, X } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { useAsync } from '../../hooks/useAsync'
import { formatDateTime, humanize } from '../../services/format'
import { aiFeedback, aiResults } from './aiService'

const parse = (s) => { try { return JSON.parse(s) } catch { return null } }

/**
 * AI results for a record (Blueprint 16.8): every result shows its reasons, confidence and model / prompt version, and
 * the user can accept, edit or reject it (ai_feedback). Hidden when the record has no AI results (all features OFF).
 */
function AiResultsPanel({ entityType, entityId }) {
  const res = useAsync(() => aiResults(entityType, entityId), [entityType, entityId])
  const [done, setDone] = useState({})
  const [error, setError] = useState(null)
  const shown = (res.data ?? []).filter((r) => r.status !== 'SHADOW') // SHADOW results are never shown to users
  if (!shown.length) return null
  const send = async (r, action) => {
    const reason = action === 'ACCEPTED' ? null : window.prompt(action === 'EDITED' ? 'What did you correct?' : 'Why is the AI result wrong?')
    if (action !== 'ACCEPTED' && !reason?.trim()) return
    setError(null)
    try { await aiFeedback(r.id, { action, reason: reason?.trim() ?? null }); setDone({ ...done, [r.id]: action }) } catch (e) { setError(e) }
  }
  return (
    <Card title={<span className="flex items-center gap-2"><Bot size={18} className="text-brand-blue" />AI checks <span className="text-[11.5px] font-normal text-brand-dim">assist only - people decide</span></span>}>
      {error && <div className="mb-3"><Alert error={error} /></div>}
      <ul className="divide-y divide-brand-border" data-testid="ai-results">
        {shown.map((r) => {
          const reasons = parse(r.reasons) ?? []
          const ok = parse(r.output)?.consistent !== false && r.applied
          return (
            <li key={r.id} className="py-2.5 text-[12.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <b>{humanize(r.feature_code)}</b>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${ok ? 'bg-brand-greenSoft text-brand-green' : 'bg-brand-amberSoft text-[#B7791F]'}`}>{humanize(r.status)}</span>
                {r.confidence != null && <span className="text-brand-dim">confidence {Math.round(Number(r.confidence) * 100)}%</span>}
                <span className="ml-auto text-[11px] text-brand-dim">{r.model_version} · prompt {r.prompt_version} · {formatDateTime(r.at)}</span>
              </div>
              <ul className="ml-4 mt-1 list-disc text-brand-slate">{reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
              <div className="mt-1.5 flex gap-1.5">
                {done[r.id] ? <span className="text-[11.5px] text-brand-dim">Feedback recorded: {humanize(done[r.id])}</span> : <>
                  <Button size="sm" variant="ghost" icon={Check} onClick={() => send(r, 'ACCEPTED')}>Correct</Button>
                  <Button size="sm" variant="ghost" icon={PencilLine} onClick={() => send(r, 'EDITED')}>Partly right</Button>
                  <Button size="sm" variant="ghost" icon={X} onClick={() => send(r, 'REJECTED')}>Wrong</Button>
                </>}
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export default AiResultsPanel
