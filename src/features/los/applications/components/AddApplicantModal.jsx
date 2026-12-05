import { useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Modal from '../../../../components/ui/Modal'
import { addApplicant } from '../services/applicationService'
import PersonFields from './PersonFields'
import { EMPTY_PERSON, toPersonPayload } from './personForm'

const ROLES = [{ code: 'CO_APPLICANT', label: 'Co-applicant' }, { code: 'GUARANTOR', label: 'Guarantor' }]

function AddApplicantModal({ open, applicationId, onClose, onAdded, relationships, employmentTypes }) {
  const [role, setRole] = useState('CO_APPLICANT')
  const [relationship, setRelationship] = useState('')
  const [incomeConsidered, setIncomeConsidered] = useState(true)
  const [person, setPerson] = useState(EMPTY_PERSON)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const close = () => {
    setPerson(EMPTY_PERSON); setRelationship(''); setError(null)
    onClose()
  }

  const save = async () => {
    setBusy(true); setError(null)
    try {
      await addApplicant(applicationId, { role, relationship, incomeConsidered, person: toPersonPayload(person) })
      onAdded()
      close()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const fieldErrors = error?.fieldErrors?.() ?? {}
  return (
    <Modal open={open} title="Add co-applicant / guarantor" onClose={close} busy={busy} width="max-w-3xl"
      footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button><Button loading={busy} onClick={save}>Add person</Button></>}>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <FormField label="Role" name="role" as="select" required options={ROLES} value={role} onChange={(e) => setRole(e.target.value)} />
        <FormField label="Relationship to primary" name="relationship" as="select" required options={relationships}
          value={relationship} onChange={(e) => setRelationship(e.target.value)} error={fieldErrors.relationship} />
        <label className="flex items-end gap-2 pb-2 text-[13px] font-medium">
          <input type="checkbox" checked={incomeConsidered} onChange={(e) => setIncomeConsidered(e.target.checked)} className="h-4 w-4 accent-brand-red" />
          Consider income for eligibility
        </label>
      </div>
      <PersonFields value={person} onChange={setPerson} errors={fieldErrors} prefix="person" employmentTypes={employmentTypes} />
      <div className="mt-4"><Alert error={error && !error.errors.length ? error : null} /></div>
    </Modal>
  )
}

export default AddApplicantModal
