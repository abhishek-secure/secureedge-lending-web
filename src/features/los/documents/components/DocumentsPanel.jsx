import { CheckCircle2, Download, FileText, Paperclip, Send, Upload, XCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import FormField from '../../../../components/forms/FormField'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import Loader from '../../../../components/ui/Loader'
import Modal from '../../../../components/ui/Modal'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDateTime, humanize } from '../../../../services/format'
import { getMaster } from '../../applications/services/referenceDataService'
import { ACCEPT, MAX_BYTES, completeDocuments, downloadDocument, getDocuments, reviewDocument, uploadDocument }
  from '../services/documentService'

const STATE = {
  MISSING: ['Missing', 'bg-brand-bg text-brand-slate'],
  PENDING_REVIEW: ['Awaiting verification', 'bg-brand-amberSoft text-[#B7791F]'],
  VERIFIED: ['Verified', 'bg-brand-greenSoft text-brand-green'],
  REJECTED: ['Rejected', 'bg-brand-redSoft text-brand-redDark'],
}
const DOC_STATUS = { UPLOADED: 'awaiting verification', VERIFIED: 'verified', REJECTED: 'rejected' }
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/**
 * LOS stage 3 panel: checklist per applicant, uploads, verification (never by the uploader), and the
 * hand-off to credit assessment. Buttons follow `actions` / `reviewable` from the API.
 */
function DocumentsPanel({ applicationId, onStageChange }) {
  const docs = useAsync(() => getDocuments(applicationId), [applicationId])
  const types = useAsync(() => getMaster('DOCUMENT_TYPE'), [])
  const [busy, setBusy] = useState(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [confirmComplete, setConfirmComplete] = useState(false)
  const fileInput = useRef(null)
  const target = useRef(null)

  if (docs.loading && !docs.data) return <Card title="Documents"><Loader /></Card>
  if (docs.error) return <Card title="Documents"><Alert error={docs.error} /></Card>
  const { applicants, actions, allMandatoryVerified } = docs.data

  const pick = (applicantId, docType) => {
    target.current = { applicantId, docType }
    fileInput.current.value = ''
    fileInput.current.click()
  }

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    if (file.size > MAX_BYTES) { setError({ message: 'File is larger than the 10 MB limit.' }); return }
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) { setError({ message: 'Only PDF, JPG and PNG files are accepted.' }); return }
    const key = `${target.current.applicantId}-${target.current.docType}`
    setBusy(key); setProgress(0)
    try {
      docs.setData(await uploadDocument(applicationId, { ...target.current, file }, setProgress))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(null); setProgress(null)
    }
  }

  const review = async (docId, body) => {
    setBusy(`r-${docId}`); setError(null)
    try {
      docs.setData(await reviewDocument(applicationId, docId, body))
    } catch (err) {
      setError(err)
      throw err
    } finally {
      setBusy(null)
    }
  }

  const mandatory = applicants.flatMap((a) => a.items.filter((i) => i.mandatory))
  const done = mandatory.filter((i) => i.state === 'VERIFIED').length

  return (
    <Card title={<span className="flex items-center gap-2"><Paperclip size={18} className="text-brand-red" />Documents</span>}
      actions={<>
        <span className="text-[12px] text-brand-dim" data-testid="docs-progress">{done} of {mandatory.length} mandatory verified</span>
        {actions.canComplete && <Button size="sm" icon={Send} onClick={() => setConfirmComplete(true)}>Send to credit assessment</Button>}
      </>}
      bodyClassName="p-0">
      <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={onFile} data-testid="doc-file-input" />
      {error && <div className="px-5 pt-4"><Alert error={error} /></div>}

      {applicants.map((a) => (
        <section key={a.applicantId} className="border-b border-brand-border px-5 py-4 last:border-b-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13.5px] font-semibold">{a.name} <span className="font-normal text-brand-dim">· {humanize(a.role)}</span></h3>
            {actions.canUpload && types.data && (
              <select aria-label={`Add other document for ${a.name}`} className="se-input h-8 w-auto text-[12px]" value=""
                onChange={(e) => e.target.value && pick(a.applicantId, e.target.value)}>
                <option value="">+ Other document…</option>
                {types.data.filter((t) => !a.items.some((i) => i.docType === t.code && i.inChecklist))
                  .map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
              </select>
            )}
          </div>
          <ul className="space-y-2">
            {a.items.map((item) => {
              const [label, cls] = STATE[item.state]
              const key = `${a.applicantId}-${item.docType}`
              return (
                <li key={item.docType} className="rounded-lg border border-brand-border px-3.5 py-2.5" data-testid={`doc-${a.role}-${item.docType}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <FileText size={16} className="text-brand-dim" />
                    <p className="flex-1 text-[13px] font-semibold">
                      {item.label}
                      <span className={`ml-2 rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${item.mandatory ? 'bg-brand-blueSoft text-brand-blue' : 'bg-brand-bg text-brand-dim'}`}>
                        {item.mandatory ? 'Mandatory' : 'Optional'}
                      </span>
                    </p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${cls}`}>{label}</span>
                    {actions.canUpload && item.state !== 'VERIFIED' && (
                      <Button size="sm" variant="secondary" icon={Upload} loading={busy === key} onClick={() => pick(a.applicantId, item.docType)}>
                        {busy === key && progress != null ? `${progress}%` : item.documents.length ? 'Upload new' : 'Upload'}
                      </Button>
                    )}
                  </div>
                  {item.documents.length > 0 && (
                    <ul className="mt-2 space-y-1.5 border-t border-dashed border-brand-border pt-2">
                      {item.documents.map((d) => (
                        <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                          <button type="button" className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline"
                            onClick={() => downloadDocument(applicationId, d.id, d.fileName).catch(setError)}>
                            <Download size={13} />{d.fileName}
                          </button>
                          <span className="text-brand-dim">
                            {kb(d.sizeBytes)} · {d.uploadedByName ?? 'user'} · {formatDateTime(d.uploadedAt)} · {DOC_STATUS[d.status]}
                            {d.reviewedByName && <> by {d.reviewedByName}</>}
                            {d.reviewRemarks && <> — “{d.reviewRemarks}”</>}
                          </span>
                          {d.reviewable && (
                            <span className="ml-auto flex gap-1.5">
                              <Button size="sm" variant="secondary" icon={CheckCircle2} loading={busy === `r-${d.id}`}
                                onClick={() => review(d.id, { decision: 'VERIFIED', remarks: null }).catch(() => {})}>Verify</Button>
                              <Button size="sm" variant="danger" icon={XCircle} onClick={() => setRejecting(d)}>Reject</Button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <RejectDocumentModal doc={rejecting} onClose={() => setRejecting(null)}
        onReject={(remarks) => review(rejecting.id, { decision: 'REJECTED', remarks })} />
      <Modal open={confirmComplete} title="Send to credit assessment" onClose={() => setConfirmComplete(false)} busy={busy === 'complete'}
        footer={<><Button variant="secondary" onClick={() => setConfirmComplete(false)}>Back</Button>
          <Button icon={Send} loading={busy === 'complete'} disabled={!allMandatoryVerified} onClick={async () => {
            setBusy('complete'); setError(null)
            try {
              await completeDocuments(applicationId)
              setConfirmComplete(false)
              onStageChange('All mandatory documents verified. The application moved to credit assessment.')
            } catch (err) {
              setError(err); setConfirmComplete(false)
            } finally {
              setBusy(null)
            }
          }}>Send</Button></>}>
        <p className="text-[13px] text-brand-slate">All {mandatory.length} mandatory documents are verified. The application moves to
          <b> Credit Assessment</b>; documents can no longer be added from this screen.</p>
      </Modal>
    </Card>
  )
}

/** Rejecting a document needs a reason (shown to the uploader so they can replace it). */
function RejectDocumentModal({ doc, onClose, onReject }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  if (!doc) return null
  return (
    <Modal open title={`Reject ${doc.fileName}`} onClose={onClose} busy={busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Back</Button>
        <Button variant="danger" loading={busy} disabled={remarks.trim().length < 3} onClick={async () => {
          setBusy(true); setError(null)
          try { await onReject(remarks.trim()); setRemarks(''); onClose() } catch (e) { setError(e) } finally { setBusy(false) }
        }}>Reject document</Button></>}>
      <FormField label="Reason (visible to the uploader)" name="docRejectRemarks" required>
        <textarea id="f-docRejectRemarks" rows={3} maxLength={500} className="se-input h-auto py-2" value={remarks}
          onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Statement older than 6 months" />
      </FormField>
      <div className="mt-3"><Alert error={error} /></div>
    </Modal>
  )
}

export default DocumentsPanel
