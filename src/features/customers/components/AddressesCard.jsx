import { Mail } from 'lucide-react'
import { useState } from 'react'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import Loader from '../../../components/ui/Loader'
import { useAuth } from '../../../context/AuthContext'
import { useAsync } from '../../../hooks/useAsync'
import { formatDateTime } from '../../../services/format'
import { ADDRESS_TYPES, listAddresses, setCommunicationAddress } from '../services/customerService'
import AddressModal from './AddressModal'

/**
 * Customer's current / permanent / office addresses and which one letters go to. Changes are refused
 * while a signed document carrying the address is in progress (e.g. between sanction and disbursal).
 */
function AddressesCard({ customerId }) {
  const { can } = useAuth()
  const canEdit = can('CUSTOMER:ADDRESS_UPDATE')
  const list = useAsync(() => listAddresses(customerId), [customerId])
  const [editing, setEditing] = useState(null) // { type, address }
  const [busyType, setBusyType] = useState(null)
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)

  const byType = Object.fromEntries((list.data ?? []).map((a) => [a.type, a]))
  const label = (type) => ADDRESS_TYPES.find((t) => t.code === type)?.label ?? type

  const saved = (a, wasEdit) => {
    setEditing(null); setError(null)
    setNotice(`${label(a.type)} ${wasEdit ? 'changed' : 'added'}.${a.communication && !wasEdit ? ' Letters will go to this address.' : ''}`)
    list.reload()
  }
  const sendLettersHere = async (type) => {
    setBusyType(type); setError(null); setNotice(null)
    try {
      await setCommunicationAddress(customerId, type)
      setNotice(`Letters and notices will go to the ${label(type).toLowerCase()} from now on.`)
      list.reload()
    } catch (e) { setError(e) } finally { setBusyType(null) }
  }

  return (
    <Card title="Addresses" className="mt-5">
      {list.loading && !list.data ? <Loader /> : list.error ? <Alert error={list.error} /> : (
        <div className="space-y-4">
          {notice && <Alert tone="success">{notice}</Alert>}
          <Alert error={error} />
          <div className="grid gap-4 md:grid-cols-3">
            {ADDRESS_TYPES.map(({ code, label: title }) => {
              const a = byType[code]
              return (
                <div key={code} className={`flex flex-col rounded-lg border p-4 ${a?.communication ? 'border-brand-blue/50 bg-brand-blueSoft/30' : 'border-brand-border'}`}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-brand-slate">{title}</p>
                    {a?.communication && <span className="inline-flex items-center gap-1 rounded-full bg-brand-blueSoft px-2 py-0.5 text-[11px] font-semibold text-brand-blue"><Mail size={12} /> Letters go here</span>}
                  </div>
                  {a ? (
                    <div className="flex-1 text-[13px] leading-relaxed">
                      <p>{a.line1}</p>
                      {a.line2 && <p>{a.line2}</p>}
                      {a.landmark && <p className="text-brand-slate">Near {a.landmark}</p>}
                      <p>{[a.city, a.district !== a.city ? a.district : null].filter(Boolean).join(', ')}</p>
                      <p>{a.stateName} – <span className="font-mono">{a.pincode}</span></p>
                      <p className="mt-2 text-[11.5px] text-brand-dim">Updated {formatDateTime(a.updatedAt)}</p>
                    </div>
                  ) : <p className="flex-1 text-[13px] text-brand-dim">Not given</p>}
                  {canEdit && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => { setNotice(null); setEditing({ type: code, address: a ?? null }) }}>{a ? 'Change' : 'Add'}</Button>
                      {a && !a.communication && <Button size="sm" variant="ghost" loading={busyType === code} onClick={() => sendLettersHere(code)}>Use for letters</Button>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-[11.5px] text-brand-dim">City, district and state come from the pincode master. Addresses cannot be changed while a loan agreement carrying them is being signed (between sanction and disbursal).</p>
        </div>
      )}
      {editing && <AddressModal customerId={customerId} type={editing.type} address={editing.address} onClose={() => setEditing(null)} onSaved={saved} />}
    </Card>
  )
}

export default AddressesCard
