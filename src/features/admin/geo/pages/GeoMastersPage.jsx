import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { useUserNames } from '../../../../hooks/useUserNames'
import IfscTab from '../components/IfscTab'
import NegativeApprovalsTab from '../components/NegativeApprovalsTab'
import PincodesTab from '../components/PincodesTab'
import { pendingPincodeChanges } from '../services/geoMasterService'

const TABS = [
  { code: 'pincodes', label: 'Pincodes' },
  { code: 'ifsc', label: 'IFSC' },
  { code: 'approvals', label: 'Negative-area approvals' },
]

/** Pincode and IFSC masters for masters admins (ADMIN_MASTERS:MANAGE). */
function GeoMastersPage() {
  const { can } = useAuth()
  const canManage = can('ADMIN_MASTERS:MANAGE')
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.code === params.get('tab')) ? params.get('tab') : TABS[0].code
  const pending = useAsync(() => (canManage ? pendingPincodeChanges() : Promise.resolve([])), [])
  const who = useUserNames()
  const [notice, setNotice] = useState(null)

  const pendingList = pending.data ?? []
  const pendingByPincode = Object.fromEntries(pendingList.map((c) => [c.pincode, c]))
  const choose = (code) => { setNotice(null); setParams((p) => { const n = new URLSearchParams(p); n.set('tab', code); return n }, { replace: true }) }
  const notify = (text) => setNotice(text)

  return (
    <>
      <PageHeader title="Pincode & IFSC" subtitle="Masters behind address and bank-account checks. Details save directly; marking or clearing a negative area needs another admin's approval." />

      <div className="mb-4 flex rounded-lg border border-brand-border bg-white p-1 w-fit" role="tablist">
        {TABS.map((t) => (
          <button key={t.code} type="button" role="tab" aria-selected={tab === t.code}
            className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${tab === t.code ? 'bg-brand-red text-white' : 'text-brand-slate hover:bg-brand-bg'}`}
            onClick={() => choose(t.code)}>
            {t.label}
            {t.code === 'approvals' && pendingList.length > 0 && (
              <span className={`ml-2 rounded-full px-1.5 text-[11px] ${tab === t.code ? 'bg-white/25' : 'bg-brand-amberSoft text-[#B7791F]'}`}>{pendingList.length}</span>
            )}
          </button>
        ))}
      </div>

      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}

      {tab === 'pincodes' && (
        <PincodesTab canManage={canManage} pendingByPincode={pendingByPincode} who={who} notify={notify}
          onChangeRequested={(c) => { notify(`Request #${c.id} to ${c.negativeArea ? 'mark' : 'clear'} ${c.pincode} as a negative area sent. Another admin must approve it.`); pending.reload() }} />
      )}
      {tab === 'ifsc' && <IfscTab canManage={canManage} notify={notify} />}
      {tab === 'approvals' && (
        <NegativeApprovalsTab pending={pending} who={who}
          onDecided={(c) => { notify(`Request #${c.id} for ${c.pincode} ${c.status === 'APPROVED' ? 'approved: the change is now applied' : 'rejected'}.`); pending.reload() }} />
      )}
    </>
  )
}

export default GeoMastersPage
