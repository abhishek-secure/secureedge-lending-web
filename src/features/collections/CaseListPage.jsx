import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import FormField from '../../components/forms/FormField'
import Alert from '../../components/ui/Alert'
import Card from '../../components/ui/Card'
import EmptyState from '../../components/ui/EmptyState'
import Loader from '../../components/ui/Loader'
import PageHeader from '../../components/ui/PageHeader'
import { useAuth } from '../../context/AuthContext'
import { useAsync } from '../../hooks/useAsync'
import { formatDate } from '../../services/format'
import { allCases, myCases } from './collectionService'
import SendRemindersButton from './SendRemindersButton'

/** Agent: my allocated cases. Manager (mode="all"): every case in scope with filters. */
function CaseListPage({ mode = 'mine' }) {
  const [params, setParams] = useSearchParams()
  const { can } = useAuth()
  const [notice, setNotice] = useState(null)
  const bucket = params.get('bucket') ?? ''
  const status = params.get('status') ?? 'OPEN'
  const { data, error, loading } = useAsync(() => (mode === 'mine' ? myCases()
    : allCases({ bucket: bucket || undefined, status: status || undefined })), [mode, bucket, status])
  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p) }
  return (
    <>
      <PageHeader title={mode === 'mine' ? 'My collection cases' : 'Collections'}
        subtitle={mode === 'mine' ? 'Cases allocated to you - calls and visits only 08:00-19:00 IST' : 'All cases in your branches'}
        actions={mode !== 'mine' && can('LMS_COLLECTION:MANAGE') && <SendRemindersButton onResult={setNotice} />} />
      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}
      <Card bodyClassName="p-0">
        {mode !== 'mine' && (
          <div className="grid gap-3 border-b border-brand-border p-4 sm:grid-cols-4">
            <FormField label="Bucket" name="colBucket" as="select" value={bucket} onChange={(e) => set('bucket', e.target.value)}
              options={[{ code: '', label: 'All' }, ...['1-30', '31-60', '61-90', '90+'].map((b) => ({ code: b, label: b }))]} />
            <FormField label="Status" name="colStatus" as="select" value={status} onChange={(e) => set('status', e.target.value)}
              options={[{ code: 'OPEN', label: 'Open' }, { code: 'CLOSED', label: 'Closed' }]} />
          </div>
        )}
        {loading ? <Loader /> : error ? <div className="p-4"><Alert error={error} /></div> : !data.length ? <EmptyState title="No cases" /> : (
          <div className="overflow-x-auto">
            <table className="se-table w-full" data-testid="case-table">
              <thead className="bg-brand-bg/60"><tr><th>Loan</th><th>Bucket</th><th>Channel</th><th className="!text-right">DPD</th><th>Opened</th><th className="!text-right">Broken PTPs</th></tr></thead>
              <tbody className="divide-y divide-brand-border">
                {data.map((c) => (
                  <tr key={c.id}>
                    <td><Link className="font-semibold text-brand-blue hover:underline" to={`/lms/collections/cases/${c.id}`}>{c.loan_no}</Link></td>
                    <td>{c.bucket}</td><td>{c.channel}</td>
                    <td className={`text-right font-semibold ${c.dpd > 30 ? 'text-brand-redDark' : ''}`}>{c.dpd}</td>
                    <td>{formatDate(c.opened_on)}</td>
                    <td className={`text-right ${c.broken_ptps > 0 ? 'font-semibold text-brand-redDark' : ''}`}>{c.broken_ptps}</td>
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

export default CaseListPage
