import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Alert from '../../../../components/ui/Alert'
import Button from '../../../../components/ui/Button'
import Card from '../../../../components/ui/Card'
import EmptyState from '../../../../components/ui/EmptyState'
import Loader from '../../../../components/ui/Loader'
import PageHeader from '../../../../components/ui/PageHeader'
import { useAuth } from '../../../../context/AuthContext'
import { useAsync } from '../../../../hooks/useAsync'
import { formatDate } from '../../../../services/format'
import { getProducts } from '../../../los/applications/services/referenceDataService'
import ReasonRequestModal from '../../configChanges/components/ReasonRequestModal'
import { listConfigChanges } from '../../configChanges/services/configChangeService'
import { todayIso } from '../../products/services/productAdminService'
import ScorecardEditor from '../components/ScorecardEditor'
import { CONFIG_TYPE, decisionLabel, EMPTY_FORM, getScorecard, groupKey, listScorecards, nextDay, paramLabel,
  requestDeactivateScorecard, toForm } from '../services/scorecardService'

/** In force = the latest active version that has started; later active ones are scheduled. */
function versionStates(versions, today) {
  const active = versions.filter((v) => v.active)
  const current = active.filter((v) => v.effectiveFrom <= today).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
  return Object.fromEntries(versions.map((v) => [v.id,
    !v.active ? ['Inactive', 'bg-brand-bg text-brand-slate']
      : v.id === current?.id ? ['In force', 'bg-brand-greenSoft text-brand-green']
        : v.effectiveFrom > today ? ['Scheduled', 'bg-brand-blueSoft text-brand-blue'] : ['Superseded', 'bg-brand-bg text-brand-slate']]))
}

/** Scorecards: versioned (never edited), maker-checker via Config approvals. */
function ScorecardPage() {
  const { can } = useAuth()
  const canEdit = can('ADMIN_POLICY:UPDATE')
  const canSeeChanges = can('ADMIN_CONFIG:VIEW')
  const [params, setParams] = useSearchParams()
  const selectedId = Number(params.get('id')) || null

  const data = useAsync(() => Promise.all([
    listScorecards(),
    getProducts().catch(() => []),
    canSeeChanges ? listConfigChanges({ status: 'PENDING', type: CONFIG_TYPE }) : Promise.resolve([]),
  ]), [])
  const [headers, products, pendingChanges] = data.data ?? [[], [], []]
  const today = todayIso()

  const groups = useMemo(() => {
    const m = new Map()
    for (const h of headers) {
      const k = groupKey(h)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(h)
    }
    return [...m.entries()].map(([k, vs]) => [k, vs.sort((a, b) => b.version - a.version)])
  }, [headers])
  const states = useMemo(() => Object.assign({}, ...groups.map(([, vs]) => versionStates(vs, today))), [groups, today])
  const selected = headers.find((h) => h.id === selectedId) ?? groups[0]?.[1].find((v) => states[v.id]?.[0] === 'In force') ?? groups[0]?.[1][0]
  const detail = useAsync(() => (selected ? getScorecard(selected.id) : Promise.resolve(null)), [selected?.id])

  const [editor, setEditor] = useState(null) // { initial, isNewVersion }
  const [deactivating, setDeactivating] = useState(null)
  const [notice, setNotice] = useState(null)

  const latestFrom = (code, productCode) => headers.filter((h) => h.code === code && (h.productCode ?? null) === (productCode ?? null))
    .map((h) => h.effectiveFrom).sort().at(-1) ?? null
  const pendingFor = (h) => pendingChanges.find((c) => c.configKey === `id:${h.id}`)
  const requested = (change) => {
    setEditor(null); setDeactivating(null)
    setNotice(`Change request #${change.id} sent. It goes live after another admin approves it in Config approvals.`)
    data.reload()
  }
  const startNewVersion = (spec) => {
    const latest = latestFrom(spec.code, spec.productCode)
    const from = latest && latest >= today ? nextDay(latest) : today
    setEditor({ initial: { ...toForm(spec), effectiveFrom: from }, isNewVersion: true })
  }
  const select = (id) => setParams((p) => { const n = new URLSearchParams(p); n.set('id', String(id)); return n }, { replace: true })

  if (data.loading && !data.data) return <Loader full />
  const s = detail.data?.scorecard
  return (
    <>
      <PageHeader title="Scorecards" subtitle="How applicants are scored and graded. A change is always a new version; versions are never edited."
        actions={canEdit && <Button icon={Plus} onClick={() => setEditor({ initial: EMPTY_FORM, isNewVersion: false })}>New scorecard</Button>} />
      <div className="mb-4 space-y-3">
        {data.error && <Alert error={data.error} />}
        {notice && <Alert tone="success">{notice}</Alert>}
        {pendingChanges.length > 0 && (
          <Alert tone="info">
            {pendingChanges.length} scorecard request{pendingChanges.length > 1 ? 's are' : ' is'} waiting for approval.{' '}
            <Link to="/admin/config-changes?status=PENDING&type=SCORECARD" className="font-semibold underline">Open Config approvals</Link>
          </Alert>
        )}
      </div>

      {!groups.length ? <Card><EmptyState title="No scorecards" /></Card> : (
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <div className="space-y-4">
            {groups.map(([k, versions]) => (
              <Card key={k} bodyClassName="p-0"
                title={<span className="text-[14px]">{versions[0].code}<span className="block text-[11.5px] font-normal text-brand-dim">{versions[0].productCode ?? 'Default (all products)'}</span></span>}>
                <ul className="divide-y divide-brand-border">
                  {versions.map((v) => {
                    const [label, cls] = states[v.id]
                    return (
                      <li key={v.id}>
                        <button type="button" onClick={() => select(v.id)}
                          className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-[12.5px] hover:bg-brand-bg/60 ${selected?.id === v.id ? 'bg-brand-blueSoft/50' : ''}`}>
                          <span><b>v{v.version}</b> · from {formatDate(v.effectiveFrom)}</span>
                          <span className="flex items-center gap-1">
                            {pendingFor(v) && <span className="rounded-full bg-brand-amberSoft px-2 py-0.5 text-[10.5px] font-semibold text-[#B7791F]">Pending</span>}
                            <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${cls}`}>{label}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            ))}
          </div>

          <Card title={selected ? `${selected.code} v${selected.version}` : 'Scorecard'}
            actions={canEdit && s && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => startNewVersion(s)}>New version from this</Button>
                {selected.active && !pendingFor(selected) && <Button size="sm" variant="ghost" onClick={() => setDeactivating(selected)}>Deactivate</Button>}
              </div>
            )}>
            {detail.loading ? <Loader /> : detail.error ? <Alert error={detail.error} /> : !s ? <EmptyState title="Pick a version" /> : (
              <div className="space-y-5 text-[12.5px]">
                <p className="text-brand-slate">{s.description || 'No description.'} · effective from <b>{formatDate(s.effectiveFrom)}</b>
                  {' '}· applies to <b>{s.productCode ?? 'every product without its own scorecard'}</b></p>
                {s.params.map((p) => (
                  <div key={p.paramCode}>
                    <h4 className="mb-1 font-semibold">{paramLabel(p.paramCode)} <span className="font-normal text-brand-dim">· weight {p.weight}%</span></h4>
                    <table className="w-full">
                      <thead><tr className="text-left text-[11px] uppercase tracking-wide text-brand-dim">
                        <th className="py-1 pr-3 font-semibold">Range</th><th className="py-1 pr-3 font-semibold">Label</th><th className="py-1 font-semibold">Points</th></tr></thead>
                      <tbody className="divide-y divide-brand-border">
                        {p.bands.map((b) => (
                          <tr key={`${b.forMissing}-${b.from}-${b.label}`}>
                            <td className="py-1 pr-3">{b.forMissing ? <i>Missing value</i> : b.to == null ? `${b.from} and above` : `${b.from} to below ${b.to}`}</td>
                            <td className="py-1 pr-3">{b.label}</td>
                            <td className="py-1 font-semibold">{b.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
                <div>
                  <h4 className="mb-1 font-semibold">Grades</h4>
                  <table className="w-full">
                    <thead><tr className="text-left text-[11px] uppercase tracking-wide text-brand-dim">
                      <th className="py-1 pr-3 font-semibold">Grade</th><th className="py-1 pr-3 font-semibold">Total from</th>
                      <th className="py-1 pr-3 font-semibold">Decision</th><th className="py-1 font-semibold">ROI premium</th></tr></thead>
                    <tbody className="divide-y divide-brand-border">
                      {[...s.grades].sort((a, b) => b.minScore - a.minScore).map((g) => (
                        <tr key={g.grade}>
                          <td className="py-1 pr-3 font-semibold">{g.grade}</td><td className="py-1 pr-3">{g.minScore}</td>
                          <td className="py-1 pr-3">{decisionLabel(g.decision)}</td><td className="py-1">+{Number(g.roiPremium)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {editor && (
        <ScorecardEditor initial={editor.initial} isNewVersion={editor.isNewVersion} products={products} latestFrom={latestFrom}
          onClose={() => setEditor(null)} onRequested={requested} />
      )}
      <ReasonRequestModal open={Boolean(deactivating)} title={`Deactivate ${deactivating?.code ?? ''} v${deactivating?.version ?? ''}`}
        send={(reason) => requestDeactivateScorecard(deactivating.id, reason)} onClose={() => setDeactivating(null)} onRequested={requested}>
        Once approved, this version is no longer used for scoring. The backend keeps at least one active default scorecard.
      </ReasonRequestModal>
    </>
  )
}

export default ScorecardPage
