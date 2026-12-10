import { useEffect, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { TEXT_MAX, TEXT_MIN } from '../../configChanges/services/configChangeService'
import { DOCUMENTS, getClause, LANGUAGE, requestUpsertClause } from '../services/legalClauseService'

/**
 * Add a clause, or reword / reactivate one (`clause` = { documentType, clauseNo }; loaded fresh).
 * Same limits as the backend: title 3-150, body 20-4000, legal reference 3-60, clause number from the
 * document's minimum to 99.
 */
function ClauseFormModal({ documentType, clause, taken, onClose, onRequested }) {
  const isEdit = Boolean(clause)
  const doc = DOCUMENTS.find((d) => d.code === documentType)
  const [form, setForm] = useState(isEdit ? null : { clauseNo: '', title: '', body: '', legalRef: '', reason: '' })
  const [loadError, setLoadError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isEdit) return
    getClause(documentType, LANGUAGE, clause.clauseNo)
      .then((c) => setForm({ clauseNo: String(c.clauseNo), title: c.title, body: c.body, legalRef: c.legalRef ?? '', reason: '', active: c.active, original: c }))
      .catch(setLoadError)
  }, [documentType, clause, isEdit])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const no = Number(form?.clauseNo)
  const len = (k) => form?.[k].trim().length ?? 0
  const problems = !form ? [] : [
    form.clauseNo !== '' && (!Number.isInteger(no) || no < doc.minClause || no > 99)
      && `Clause number must be ${doc.minClause} to 99${doc.minClause === 7 ? ' (clauses 1-6 of the agreement are printed from the sanction)' : ''}`,
    !isEdit && form.clauseNo !== '' && taken.has(no) && `Clause ${no} already exists: reword it from the list instead`,
    form.title && (len('title') < 3 || len('title') > 150) && 'Title: 3 to 150 characters',
    form.body && (len('body') < 20 || len('body') > 4000) && 'Text: 20 to 4000 characters',
    form.legalRef && (len('legalRef') < 3 || len('legalRef') > 60) && 'Legal reference: 3 to 60 characters',
  ].filter(Boolean)
  const complete = form && form.clauseNo !== '' && form.title.trim() && form.body.trim() && form.legalRef.trim()
  const changed = !isEdit || !form?.active || ['title', 'body', 'legalRef'].some((k) => (form.original[k] ?? '') !== form[k].trim())
  const reasonOk = len('reason') >= TEXT_MIN

  const save = async () => {
    setBusy(true); setError(null)
    try {
      const change = await requestUpsertClause(documentType, LANGUAGE, no,
        { title: form.title.trim(), body: form.body.trim(), legalRef: form.legalRef.trim(), reason: form.reason.trim() })
      onRequested(change)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const fe = error?.fieldErrors?.() ?? {}
  const title = !isEdit ? `New ${doc.label.toLowerCase()} clause` : form && !form.active ? `Reinstate clause ${clause.clauseNo}` : `Reword clause ${clause.clauseNo}`
  return (
    <Modal open title={title} onClose={onClose} busy={busy} width="max-w-3xl"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!complete || !changed || !reasonOk || problems.length > 0} onClick={save}>Send for approval</Button></>}>
      {loadError ? <Alert error={loadError} /> : !form ? <Loader /> : (
        <div className="space-y-4">
          <Alert tone="info">Only text approved by the bank&apos;s legal team should go here. It prints in every new {doc.label.toLowerCase()} once another admin approves it.</Alert>
          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <FormField label="Clause no." name="clauseNo" type="number" min={doc.minClause} max="99" required value={form.clauseNo}
              onChange={set('clauseNo')} disabled={isEdit} error={fe.clauseNo} hint={`${doc.minClause} to 99`} />
            <FormField label="Title" name="title" required maxLength={150} value={form.title} onChange={set('title')} error={fe.title} />
          </div>
          <FormField label="Clause text" name="body" required error={fe.body} hint={`${len('body')}/4000 · at least 20 characters · English`}>
            <textarea id="f-body" className="se-input h-auto py-2 leading-relaxed" rows={8} maxLength={4000} value={form.body} onChange={set('body')} />
          </FormField>
          <FormField label="Legal approval reference" name="legalRef" required maxLength={60} value={form.legalRef} onChange={set('legalRef')}
            error={fe.legalRef} placeholder="e.g. LEGAL/2026/045" hint="The legal team's reference for approving this wording (3 to 60 characters)" />
          {problems.map((p) => <Alert key={p}>{p}</Alert>)}
          <FormField label="Reason for the change" name="reason" required error={fe.reason}
            hint={`${len('reason')}/${TEXT_MAX} · at least ${TEXT_MIN} characters · shown to the approver`}>
            <textarea id="f-reason" className="se-input h-auto py-2" rows={2} maxLength={TEXT_MAX} value={form.reason} onChange={set('reason')} />
          </FormField>
          {error && !error.errors?.length && <Alert error={error} />}
        </div>
      )}
    </Modal>
  )
}

export default ClauseFormModal
