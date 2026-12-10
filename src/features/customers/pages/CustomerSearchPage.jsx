import { Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import FormField from '../../../components/forms/FormField'
import Alert from '../../../components/ui/Alert'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import PageHeader from '../../../components/ui/PageHeader'
import { formatDate, humanize } from '../../../services/format'
import { MOBILE_PATTERN, PAN_PATTERN, searchCustomers } from '../services/customerService'

const MODES = [{ code: 'pan', label: 'PAN' }, { code: 'mobile', label: 'Mobile number' }]

/** Last results (masked data only), so going back from a customer keeps the list. Not the typed PAN / mobile. */
let lastSearch = { mode: 'pan', results: null }

/**
 * Find a customer by exact PAN or mobile. Results stay in page state only: PII is never put in the URL.
 */
function CustomerSearchPage() {
  const [mode, setMode] = useState(lastSearch.mode)
  const [value, setValue] = useState('')
  const [results, setResultsState] = useState(lastSearch.results) // null = not searched yet
  const setResults = (r) => { lastSearch = { mode, results: r }; setResultsState(r) }
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const valid = mode === 'pan' ? PAN_PATTERN.test(value) : MOBILE_PATTERN.test(value)
  const formatHint = mode === 'pan' ? '10 characters, e.g. ABCDE1234F' : '10 digits starting with 6–9'

  const search = async (e) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true); setError(null)
    try {
      setResults(await searchCustomers(mode === 'pan' ? { pan: value } : { mobile: value }))
    } catch (err) {
      setError(err); setResults(null)
    } finally {
      setBusy(false)
    }
  }

  const onValue = (e) => {
    const v = e.target.value
    setValue(mode === 'pan' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) : v.replace(/\D/g, '').slice(0, 10))
  }

  return (
    <>
      <PageHeader title="Customers" subtitle="Find a customer by PAN or mobile number and see their applications and loans." />

      <Card>
        <form onSubmit={search} className="flex flex-wrap items-start gap-3">
          <FormField label="Search by" name="mode" as="select" options={MODES} value={mode} className="w-48"
            onChange={(e) => { setMode(e.target.value); setValue(''); setResultsState(null); lastSearch = { mode: e.target.value, results: null }; setError(null) }}
            placeholder="Select" />
          <FormField label={mode === 'pan' ? 'PAN' : 'Mobile number'} name="value" required value={value} onChange={onValue}
            className="w-64" autoComplete="off" inputMode={mode === 'pan' ? 'text' : 'numeric'}
            placeholder={mode === 'pan' ? 'ABCDE1234F' : '9876543210'}
            error={value && !valid && value.length === 10 ? `Not a valid ${mode === 'pan' ? 'PAN' : 'mobile number'}` : null}
            hint={`Exact match. ${formatHint}`} />
          <div className="pt-[26px]">
            <Button type="submit" icon={Search} loading={busy} disabled={!valid}>Search</Button>
          </div>
        </form>
        {error && <div className="mt-4"><Alert error={error} /></div>}
      </Card>

      {results && (
        <Card className="mt-5" bodyClassName="p-0">
          {results.length ? (
            <div className="overflow-x-auto">
              <table className="se-table w-full">
                <thead className="bg-brand-bg/60">
                  <tr><th>Customer</th><th>CIF</th><th>Type</th><th>Date of birth</th><th>PAN</th><th>Mobile</th></tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {results.map((c) => (
                    <tr key={c.id}>
                      <td><Link to={`/customers/${c.id}`} className="font-semibold text-brand-blue hover:underline">{c.name}</Link></td>
                      <td>{c.cifNo ?? '—'}</td>
                      <td>{humanize(c.type)}</td>
                      <td>{formatDate(c.dob)}</td>
                      <td className="font-mono">{c.panMasked ?? '—'}</td>
                      <td className="font-mono">{c.mobileMasked ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No customer found">No customer has this {mode === 'pan' ? 'PAN' : 'mobile number'}. Check the number and try again.</EmptyState>
          )}
        </Card>
      )}
    </>
  )
}

export default CustomerSearchPage
