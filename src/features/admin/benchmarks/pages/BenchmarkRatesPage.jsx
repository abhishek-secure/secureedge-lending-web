import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { useUserNames } from '../../../../hooks/useUserNames'
import { formatDate, formatDateTime } from '../../../../services/format'
import RateDecisionModal from '../components/RateDecisionModal'
import RateFormModal from '../components/RateFormModal'
import RoiResetRunModal from '../components/RoiResetRunModal'
import { formatRate, listRates, STATUS_LABEL, STATUS_STYLE, summarise, todayIso } from '../services/benchmarkService'

/**
 * Benchmark rates for floating-rate loans. Admin enters a rate (PENDING); accounts approves or rejects;
 * the maker can never decide their own rate. Operations and auditors view only.
 */
function BenchmarkRatesPage() {
  const { user, can } = useAuth()
  const canCreate = can('ADMIN_BENCHMARK:CREATE')
  const canDecide = can('ADMIN_BENCHMARK:APPROVE')
  const canReset = can('LMS_ROI_RESET:APPLY')
  const [params, setParams] = useSearchParams()
  const filter = params.get('benchmark') ?? ''

  const data = useAsync(() => listRates(), [])
  const [creating, setCreating] = useState(null) // { benchmark }
  const [decision, setDecision] = useState(null) // { rate, action }
  const [resetting, setResetting] = useState(null) // benchmark summary
  const [notice, setNotice] = useState(null)
  const who = useUserNames()

  const rates = data.data ?? []
  const today = todayIso()
  const summary = summarise(rates, today)
  const pending = rates.filter((r) => r.status === 'PENDING').sort((a, b) => a.id - b.id)
  const history = rates.filter((r) => !filter || r.benchmark === filter)
  const currentOf = (code) => summary.find((s) => s.benchmark === code)?.current ?? null
  const choose = (code) => setParams((p) => { const n = new URLSearchParams(p); if (code) n.set('benchmark', code); else n.delete('benchmark'); return n }, { replace: true })

  const created = (r) => {
    setCreating(null)
    setNotice({ tone: 'success', text: `${r.benchmark} ${formatRate(r.rate)} from ${formatDate(r.effectiveFrom)} sent for approval. An accounts user must approve it before it is used.` })
    data.reload()
  }
  const decided = (r) => {
    setDecision(null)
    setNotice({ tone: 'success', text: `${r.benchmark} ${formatRate(r.rate)} from ${formatDate(r.effectiveFrom)} ${r.status === 'APPROVED' ? 'approved' : 'rejected'}.` })
    data.reload()
  }

  return (
    <>
      <PageHeader title="Benchmark rates" subtitle="Market rates (REPO, T-bill, MCLR…) that floating-rate loans reset against: new ROI = benchmark rate + the loan's spread."
        actions={canCreate && <Button icon={Plus} disabled={!data.data} onClick={() => { setNotice(null); setCreating({ benchmark: filter }) }}>New rate</Button>} />

      <div className="mb-4 space-y-3">
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        {data.error && <Alert error={data.error} />}
      </div>

      {data.loading && !data.data ? <Loader /> : !data.error && (
        <>
          {!rates.length ? (
            <Card><EmptyState title="No benchmark rates yet">{canCreate ? 'Enter the first rate with New rate.' : 'An admin enters rates; accounts approves them.'}</EmptyState></Card>
          ) : (
            <>
              <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="benchmark-summary">
                {summary.map((s) => (
                  <div key={s.benchmark} role="button" tabIndex={0} onClick={() => choose(filter === s.benchmark ? '' : s.benchmark)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choose(filter === s.benchmark ? '' : s.benchmark))}
                    className={`cursor-pointer rounded-card border bg-white p-4 text-left shadow-card transition hover:border-brand-red ${filter === s.benchmark ? 'border-brand-red' : 'border-brand-border'}`}>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-brand-slate">{s.benchmark}</p>
                    <p className="mt-1 text-[22px] font-bold">{s.current ? formatRate(s.current.rate) : <span className="text-[14px] font-semibold text-brand-dim">None in force</span>}</p>
                    <p className="text-[12px] text-brand-dim">{s.current ? `since ${formatDate(s.current.effectiveFrom)}` : 'no approved rate up to today'}</p>
                    {s.upcoming && <p className="mt-2 text-[12px] text-brand-slate">Next: <b>{formatRate(s.upcoming.rate)}</b> from {formatDate(s.upcoming.effectiveFrom)}</p>}
                    {s.pending > 0 && <p className="mt-2 inline-block rounded-full bg-brand-amberSoft px-2 py-0.5 text-[11px] font-semibold text-[#B7791F]">{s.pending} pending</p>}
                    {canReset && s.current && (
                      <div className="mt-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="presentation">
                        <Button size="sm" variant="secondary" onClick={() => { setNotice(null); setResetting(s) }}>Reset loans</Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {pending.length > 0 && (
                <Card title={`Waiting for approval (${pending.length})`} className="mb-5" bodyClassName="p-0">
                  <div className="overflow-x-auto">
                    <table className="se-table w-full" data-testid="pending-rates">
                      <thead className="bg-brand-bg/60"><tr><th>Benchmark</th><th>New rate</th><th>In force today</th><th>Effective from</th><th>Entered by</th><th>Remarks</th><th><span className="sr-only">Actions</span></th></tr></thead>
                      <tbody className="divide-y divide-brand-border">
                        {pending.map((r) => {
                          const cur = currentOf(r.benchmark)
                          const mine = r.createdBy === user?.id
                          return (
                            <tr key={r.id}>
                              <td className="font-semibold">{r.benchmark}</td>
                              <td className="font-semibold">{formatRate(r.rate)}</td>
                              <td>{cur ? formatRate(cur.rate) : '—'}</td>
                              <td>{formatDate(r.effectiveFrom)}</td>
                              <td>{who(r.createdBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(r.createdAt)}</p></td>
                              <td className="!whitespace-normal max-w-[260px] text-[12.5px]">{r.remarks || <span className="text-brand-dim">—</span>}</td>
                              <td>
                                {canDecide && !mine ? (
                                  <div className="flex justify-end gap-2">
                                    <Button size="sm" onClick={() => { setNotice(null); setDecision({ rate: r, action: 'APPROVE' }) }}>Approve</Button>
                                    <Button size="sm" variant="ghost" onClick={() => { setNotice(null); setDecision({ rate: r, action: 'REJECT' }) }}>Reject</Button>
                                  </div>
                                ) : <p className="text-right text-[12px] text-brand-dim">{mine ? 'Another user must decide' : 'Waiting for accounts'}</p>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              <Card bodyClassName="p-0" title="Rate history"
                actions={(
                  <select className="se-input w-48" aria-label="Filter by benchmark" value={filter} onChange={(e) => choose(e.target.value)}>
                    <option value="">All benchmarks</option>
                    {summary.map((s) => <option key={s.benchmark} value={s.benchmark}>{s.benchmark}</option>)}
                  </select>
                )}>
                {!history.length ? <EmptyState title={`No ${filter} rates`} /> : (
                  <div className="overflow-x-auto">
                    <table className="se-table w-full" data-testid="rate-history">
                      <thead className="bg-brand-bg/60"><tr><th>Benchmark</th><th>Rate</th><th>Effective from</th><th>Status</th><th>Entered by</th><th>Decided by</th><th>Remarks</th></tr></thead>
                      <tbody className="divide-y divide-brand-border">
                        {history.map((r) => {
                          const inForce = currentOf(r.benchmark)?.id === r.id
                          return (
                            <tr key={r.id} className={r.status === 'REJECTED' ? 'text-brand-dim' : ''}>
                              <td className="font-semibold">{r.benchmark}</td>
                              <td className="font-semibold">{formatRate(r.rate)}</td>
                              <td>{formatDate(r.effectiveFrom)}</td>
                              <td>
                                <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATUS_STYLE[r.status] ?? 'bg-brand-bg text-brand-slate'}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
                                {inForce && <span className="ml-2 rounded-full bg-brand-blueSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-brand-blue">In force</span>}
                                {r.status === 'APPROVED' && r.effectiveFrom > today && <span className="ml-2 rounded-full bg-brand-blueSoft px-2.5 py-0.5 text-[11.5px] font-semibold text-brand-blue">Upcoming</span>}
                              </td>
                              <td>{who(r.createdBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(r.createdAt)}</p></td>
                              <td>{r.decidedBy ? <>{who(r.decidedBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(r.decidedAt)}</p></> : <span className="text-brand-dim">—</span>}</td>
                              <td className="!whitespace-normal max-w-[260px] text-[12.5px]">{r.remarks || <span className="text-brand-dim">—</span>}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
        </>
      )}

      {resetting && <RoiResetRunModal summary={resetting} onClose={() => setResetting(null)} />}
      {creating && <RateFormModal rates={rates} initialBenchmark={creating.benchmark} onClose={() => setCreating(null)} onCreated={created} />}
      {decision && <RateDecisionModal decision={decision} current={currentOf(decision.rate.benchmark)}
        makerName={who(decision.rate.createdBy)} onClose={() => setDecision(null)} onDecided={decided} />}
    </>
  )
}

export default BenchmarkRatesPage
