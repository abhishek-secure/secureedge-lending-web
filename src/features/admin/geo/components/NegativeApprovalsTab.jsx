import { useState } from 'react'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import { useAuth } from '../../../../context/AuthContext'
import { formatDateTime } from '../../../../services/format'
import PincodeChangeDecisionModal from './PincodeChangeDecisionModal'

/** Pending negative-area requests. Any other masters admin decides; the requester cannot (PIN-104). */
function NegativeApprovalsTab({ pending, who, onDecided }) {
  const { user } = useAuth()
  const [decision, setDecision] = useState(null) // { change, approve }

  return (
    <>
      <Card bodyClassName="p-0">
        {pending.loading && !pending.data ? <Loader /> : pending.error ? <div className="p-4"><Alert error={pending.error} /></div> : !pending.data.length ? (
          <EmptyState title="Nothing waiting for approval">Negative-area requests from other admins appear here.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="pincode-changes">
              <thead className="bg-brand-bg/60"><tr><th>#</th><th>Pincode</th><th>Request</th><th>Reason</th><th>Requested by</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {pending.data.map((c) => {
                  const mine = c.requestedBy === user?.id
                  return (
                    <tr key={c.id}>
                      <td className="text-brand-dim">{c.id}</td>
                      <td className="font-mono font-semibold">{c.pincode}</td>
                      <td>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${c.negativeArea ? 'bg-brand-redSoft text-brand-redDark' : 'bg-brand-greenSoft text-brand-green'}`}>
                          {c.negativeArea ? 'Mark negative area' : 'Clear negative area'}</span>
                      </td>
                      <td className="!whitespace-normal max-w-[320px] text-[12.5px]">{c.reason}</td>
                      <td>{who(c.requestedBy)}<p className="text-[11.5px] text-brand-dim">{formatDateTime(c.requestedAt)}</p></td>
                      <td>
                        {mine ? <p className="text-right text-[12px] text-brand-dim">Another admin must decide</p> : (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" onClick={() => setDecision({ change: c, approve: true })}>Approve</Button>
                            <Button size="sm" variant="ghost" onClick={() => setDecision({ change: c, approve: false })}>Reject</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {decision && <PincodeChangeDecisionModal decision={decision} requesterName={who(decision.change.requestedBy)}
        onClose={() => setDecision(null)} onDecided={(c) => { setDecision(null); onDecided(c) }} />}
    </>
  )
}

export default NegativeApprovalsTab
