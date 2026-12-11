import { Plus } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Loader from '../../../components/ui/Loader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { useUserNames } from '../../../hooks/useUserNames'
import { formatDate, formatDateTime, formatInr, humanize } from '../../../services/format'
import { DecisionModal, RaiseChargeModal, WaiverModal } from './ChargeModals'
import { availableCharges, decideChargeRequest, decideWaiver, listChargeRequests, listCharges, listWaivers, REQUEST_LABEL, REQUEST_STYLE, SERVICED } from './chargesService'

const pill = (cls, text) => <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${cls}`}>{text}</span>
const CHARGE_STYLE = { DUE: 'bg-brand-amberSoft text-[#B7791F]', PAID: 'bg-brand-greenSoft text-brand-green', WAIVED: 'bg-brand-bg text-brand-slate' }

function Section({ title, actions, children }) {
  return (
    <section className="border-b border-brand-border last:border-b-0">
      <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        <h3 className="text-[13.5px] font-semibold">{title}</h3>{actions}
      </header>
      {children}
    </section>
  )
}

/** Loan charges with waivers and manual charges (both maker-checker). `onChange` reloads the loan balances. */
function ChargesTab({ loan, onChange }) {
  const { user, can } = useAuth()
  const who = useUserNames()
  const serviced = SERVICED.includes(loan.status)
  const canWaive = can('LMS_WAIVER:REQUEST') && serviced
  const canApproveWaiver = can('LMS_WAIVER:APPROVE')
  const canRaise = can('LMS_CHARGE:REQUEST') && serviced
  const canApproveCharge = can('LMS_CHARGE:APPROVE')

  const data = useAsync(() => Promise.all([listCharges(loan.id), listWaivers(loan.id), listChargeRequests(loan.id),
    canRaise ? availableCharges(loan.id) : Promise.resolve([])]), [loan.id, canRaise])
  const [modal, setModal] = useState(null) // { kind, item }
  const [notice, setNotice] = useState(null)

  if (data.loading && !data.data) return <Loader />
  if (data.error) return <div className="p-4"><Alert error={data.error} /></div>
  const [charges, waivers, requests, available] = data.data
  const pendingWaiver = new Set(waivers.filter((w) => w.status === 'REQUESTED').map((w) => w.chargeId))
  const done = (text, money) => { setModal(null); setNotice(text); data.reload(); if (money) onChange() }
  const decider = (requestedBy, allowed) => allowed && requestedBy !== user?.id

  return (
    <div>
      {notice && <div className="px-4 pt-4"><Alert tone="success">{notice}</Alert></div>}

      <Section title="Charges on the loan">
        {!charges.length ? <p className="px-4 pb-4 text-[13px] text-brand-dim">No charges levied.</p> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="loan-charges">
              <thead className="bg-brand-bg/60"><tr><th>Levied</th><th>Charge</th><th className="!text-right">Amount</th><th className="!text-right">GST</th>
                <th className="!text-right">Paid</th><th className="!text-right">Waived</th><th className="!text-right">Outstanding</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {charges.map((c) => (
                  <tr key={c.id}>
                    <td>{formatDate(c.leviedOn)}</td>
                    <td>{humanize(c.code)}<p className="font-mono text-[11px] text-brand-dim">{c.code}</p></td>
                    <td className="text-right">{formatInr(c.amount)}</td>
                    <td className="text-right">{formatInr(c.gst)}</td>
                    <td className="text-right">{formatInr(c.paid)}</td>
                    <td className="text-right">{formatInr(c.waived)}</td>
                    <td className="text-right font-semibold">{formatInr(c.outstanding)}</td>
                    <td>{pill(CHARGE_STYLE[c.status] ?? 'bg-brand-bg text-brand-slate', humanize(c.status))}</td>
                    <td className="text-right">
                      {pendingWaiver.has(c.id) ? pill(REQUEST_STYLE.REQUESTED, 'Waiver pending')
                        : canWaive && c.status === 'DUE' && c.outstanding > 0 && <Button size="sm" variant="ghost" onClick={() => setModal({ kind: 'waive', item: c })}>Waive</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Waiver requests">
        {!waivers.length ? <p className="px-4 pb-4 text-[13px] text-brand-dim">No waiver requests.</p> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="loan-waivers">
              <thead className="bg-brand-bg/60"><tr><th>#</th><th>Charge</th><th className="!text-right">Waive</th><th>Reason</th><th>Requested</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {waivers.map((w) => (
                  <tr key={w.id}>
                    <td className="text-brand-dim">{w.id}</td>
                    <td>{humanize(w.code)}</td>
                    <td className="text-right font-semibold">{formatInr(w.amount)}{w.gstPart > 0 && <p className="text-[11px] font-normal text-brand-dim">incl. GST {formatInr(w.gstPart)}</p>}</td>
                    <td className="!whitespace-normal max-w-[280px] text-[12.5px]">{w.reason}</td>
                    <td>{who(w.requestedBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(w.requestedAt)}</p></td>
                    <td>{pill(REQUEST_STYLE[w.status], REQUEST_LABEL[w.status] ?? w.status)}
                      {w.decidedBy && <p className="mt-1 text-[11.5px] text-brand-dim">by {who(w.decidedBy)}{w.remarks ? `: “${w.remarks}”` : ''}</p>}</td>
                    <td className="text-right">
                      {w.status === 'REQUESTED' && (decider(w.requestedBy, canApproveWaiver)
                        ? <Button size="sm" onClick={() => setModal({ kind: 'waiverDecision', item: w })}>Decide</Button>
                        : <span className="text-[12px] text-brand-dim">{w.requestedBy === user?.id ? 'Another user must decide' : 'Waiting for approval'}</span>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Manual charges" actions={canRaise && <Button size="sm" variant="secondary" icon={Plus} onClick={() => setModal({ kind: 'raise' })}>Raise charge</Button>}>
        {!requests.length ? <p className="px-4 pb-4 text-[13px] text-brand-dim">No manual charges raised.</p> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="loan-charge-requests">
              <thead className="bg-brand-bg/60"><tr><th>#</th><th>Charge</th><th className="!text-right">Amount + GST</th><th>Reason</th><th>Requested</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="text-brand-dim">{r.id}</td>
                    <td>{humanize(r.code)}{r.baseAmount ? <p className="text-[11px] text-brand-dim">on {formatInr(r.baseAmount)}</p> : null}</td>
                    <td className="text-right font-semibold">{formatInr(r.amount + r.gst)}<p className="text-[11px] font-normal text-brand-dim">{formatInr(r.amount)} + {formatInr(r.gst)}</p></td>
                    <td className="!whitespace-normal max-w-[280px] text-[12.5px]">{r.reason}</td>
                    <td>{who(r.requestedBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(r.requestedAt)}</p></td>
                    <td>{pill(REQUEST_STYLE[r.status], REQUEST_LABEL[r.status] ?? r.status)}
                      {r.decidedBy && <p className="mt-1 text-[11.5px] text-brand-dim">by {who(r.decidedBy)}{r.remarks ? `: “${r.remarks}”` : ''}</p>}</td>
                    <td className="text-right">
                      {r.status === 'REQUESTED' && (decider(r.requestedBy, canApproveCharge)
                        ? <Button size="sm" onClick={() => setModal({ kind: 'chargeDecision', item: r })}>Decide</Button>
                        : <span className="text-[12px] text-brand-dim">{r.requestedBy === user?.id ? 'Another user must decide' : 'Waiting for approval'}</span>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {modal?.kind === 'waive' && <WaiverModal loanId={loan.id} charge={modal.item} onClose={() => setModal(null)}
        onDone={(w) => done(`Waiver #${w.id} of ${formatInr(w.amount)} sent for approval.`)} />}
      {modal?.kind === 'raise' && <RaiseChargeModal loanId={loan.id} available={available} onClose={() => setModal(null)}
        onDone={(r) => done(`${humanize(r.code)} of ${formatInr(r.amount + r.gst)} sent for approval.`)} />}
      {modal?.kind === 'waiverDecision' && (
        <DecisionModal title={`Waiver #${modal.item.id}: ${humanize(modal.item.code)}`}
          summary={<p>Waive <b>{formatInr(modal.item.amount)}</b> (requested by {who(modal.item.requestedBy)}): “{modal.item.reason}”</p>}
          approveNote="Approving posts the waiver today and reduces the charge outstanding."
          decide={(action, remarks) => decideWaiver(loan.id, modal.item.id, action, remarks)} onClose={() => setModal(null)}
          onDone={(w) => done(`Waiver #${w.id} ${w.status === 'APPROVED' ? 'approved and posted' : 'rejected'}.`, w.status === 'APPROVED')} />
      )}
      {modal?.kind === 'chargeDecision' && (
        <DecisionModal title={`Charge request #${modal.item.id}: ${humanize(modal.item.code)}`}
          summary={<p>Levy <b>{formatInr(modal.item.amount + modal.item.gst)}</b> (requested by {who(modal.item.requestedBy)}): “{modal.item.reason}”</p>}
          approveNote="Approving puts the charge on the loan today; it shows in charges due."
          decide={(action, remarks) => decideChargeRequest(loan.id, modal.item.id, action, remarks)} onClose={() => setModal(null)}
          onDone={(r) => done(`Charge request #${r.id} ${r.status === 'APPROVED' ? 'approved: charge levied' : 'rejected'}.`, r.status === 'APPROVED')} />
      )}
    </div>
  )
}

export default ChargesTab
