import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'

/** Collects account number + IFSC for penny drop (or IFSC only for an IFSC lookup). */
function BankDetailsModal({ open, checkType, applicantName, onClose, onSubmit }) {
  const [form, setForm] = useState({ accountNumber: '', ifsc: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const ifscOnly = checkType === 'IFSC'
  const fe = error?.fieldErrors?.() ?? {}

  const submit = async () => {
    setBusy(true); setError(null)
    try {
      await onSubmit({ accountNumber: ifscOnly ? null : form.accountNumber.trim(), ifsc: form.ifsc.trim().toUpperCase() })
      setForm({ accountNumber: '', ifsc: '' })
      onClose()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} title={ifscOnly ? 'IFSC lookup' : 'Verify bank account (penny drop)'} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={submit} disabled={!form.ifsc || (!ifscOnly && !form.accountNumber)}>Run check</Button></>}>
      <p className="mb-4 text-[13px] text-brand-slate">
        {ifscOnly ? 'Look up the bank and branch for an IFSC.'
          : <>A ₹1 credit (or penny-less lookup) confirms the account exists and returns the holder&apos;s name, which is matched against <b>{applicantName}</b>.</>}
      </p>
      <div className="space-y-4">
        {!ifscOnly && (
          <FormField label="Account number" name="accountNumber" required inputMode="numeric" maxLength={18} autoComplete="off"
            value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value.replace(/\D/g, '') })}
            error={fe.accountNumber} hint="Stored encrypted; shown masked" />
        )}
        <FormField label="IFSC" name="ifsc" required maxLength={11} placeholder="SBIN0001234" value={form.ifsc}
          onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })} error={fe.ifsc} />
        {error && !error.errors.length && <Alert error={error} />}
      </div>
    </Modal>
  )
}

export default BankDetailsModal
