import { Link } from 'react-router-dom'
import { useState } from 'react'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Loader from '../../../components/ui/Loader'
import PageHeader from '../../../components/ui/PageHeader'
import { useAsync } from '../../../hooks/useAsync'
import { formatDate, formatInr } from '../../../services/format'
import { pendingNach, postNachResponses } from '../lmsService'

/**
 * Manual fallback for sponsor-bank results (normally ingested from the response file / webhook):
 * mark each pending presentation collected or returned (bounce -> charge + SMS + re-presentation).
 */
function NachResponsesPage() {
  const p = useAsync(() => pendingNach(), [])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const respond = async (row, status) => {
    setBusy(row.id); setError(null)
    try {
      await postNachResponses([{ presentationId: row.id, status, reasonCode: status === 'BOUNCED' ? '01' : null,
        utr: status === 'SUCCESS' ? `MANUAL${row.id}` : null }])
      setNotice(`${row.loan_no} instalment ${row.installment_no}: ${status === 'SUCCESS' ? 'collected' : 'returned'}.`)
      p.setData(await pendingNach())
    } catch (e) { setError(e) } finally { setBusy(null) }
  }
  return (
    <>
      <PageHeader title="NACH responses" subtitle="Presentations awaiting the sponsor bank's result" />
      {notice && <div className="mb-3"><Alert tone="success">{notice}</Alert></div>}
      {error && <div className="mb-3"><Alert error={error} /></div>}
      <Card bodyClassName="p-0">
        {p.loading ? <Loader /> : p.error ? <div className="p-4"><Alert error={p.error} /></div> : !p.data.length ? <EmptyState title="Nothing pending" /> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="nach-pending">
              <thead className="bg-brand-bg/60"><tr><th>Loan</th><th>EMI #</th><th>Attempt</th><th className="!text-right">Amount</th><th>Presented</th><th /></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {p.data.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="font-semibold text-brand-blue hover:underline" to={`/lms/loans/${r.loan_account_id}`}>{r.loan_no}</Link></td>
                    <td>{r.installment_no}</td><td>{r.attempt}</td><td className="text-right">{formatInr(r.amount)}</td><td>{formatDate(r.presentation_date)}</td>
                    <td className="space-x-2 text-right">
                      <Button size="sm" variant="secondary" loading={busy === r.id} onClick={() => respond(r, 'SUCCESS')}>Collected</Button>
                      <Button size="sm" variant="danger" loading={busy === r.id} onClick={() => respond(r, 'BOUNCED')}>Returned</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

export default NachResponsesPage
