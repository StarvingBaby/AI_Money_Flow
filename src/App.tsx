import { useEffect, useRef, useState } from 'react'
import { CapitalFlow } from './pages/CapitalFlow'
import { MarketRisk } from './pages/MarketRisk'
import { Outlook } from './pages/Outlook'
import { Note, Segments } from './components/Controls'
import { pageFromHash } from './lib/uiState'
import { useFinancials } from './lib/useFinancials'
import { useSourceStatus } from './lib/sourceStatus'
import { datasetIsStale } from './lib/financialData'

export default function App() {
  const [page, setPage] = useState(() => pageFromHash(window.location.hash))
  const [statusPreview, setStatusPreview] = useState('Unavailable')
  const dialog = useRef<HTMLDialogElement>(null)
  const financials = useFinancials()
  const [viewTime] = useState(() => Date.now())
  const sources = useSourceStatus()
  const sourceStatus = financials.status === 'ready' && sources.status?.sec.dataset_version === financials.data.dataset_version ? sources.status : null
  const financialCheck = sourceStatus?.sec.checked_at ?? (financials.status === 'ready' ? financials.data.last_successful_update : undefined)
  useEffect(() => {
    const navigate = () => {
      setPage(pageFromHash(window.location.hash))
      window.requestAnimationFrame(() => { document.getElementById('page-title')?.focus(); window.scrollTo(0, 0) })
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => { document.title = `AI Money Flow — ${page === 'capital' ? 'Capital Flow' : page === 'risk' ? 'Market Risk' : 'Outlook'}` }, [page])
  return <div className="publication">
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
    <header className="masthead"><a href="#/capital" className="wordmark" aria-label="AI Money Flow home">AI Money Flow<span className="wordmark-dot">.</span></a>
      <nav aria-label="Primary navigation">{([['capital', 'Capital Flow'], ['risk', 'Market Risk'], ['outlook', 'Outlook']] as const).map(([key, name]) => <a href={`#/${key}`} key={key} aria-current={page === key ? 'page' : undefined}>{name}</a>)}</nav>
      <button className="sources-button" type="button" aria-label="Data & methodology" onClick={() => dialog.current?.showModal()}><span className="sources-long">Data & methodology</span><span className="sources-short" aria-hidden="true">Sources</span><span className="source-symbol" aria-hidden="true">＋</span></button>
    </header>
    <div className="edition-strip"><span>Tracking the capital behind the AI boom</span><span>{page === 'capital' ? 'Financial statements / SEC edition' : page === 'outlook' ? 'Scenario analysis / SEC baseline' : 'Quantitative engine / data unavailable'}</span></div>
    <div className="preview-notice"><span className="small-label">Research in development</span><p>{page === 'capital' ? 'Source-traceable financial statements. Missing observations remain unavailable.' : page === 'outlook' ? 'Verified historical inputs. Illustrative assumptions. Calculated quarterly scenarios.' : 'The quantitative engine is implemented. Authorized market data is unavailable; no risk statistics are published.'}</p><span className="update-status">{page !== 'risk' && financials.status === 'ready' ? `Financial source check: ${financialCheck}` : page !== 'risk' && financials.status === 'loading' ? 'Loading financial dataset…' : 'Data refresh: not available for this view'}</span></div>
    <main id="main-content" tabIndex={-1}>{page === 'capital' ? <CapitalFlow financials={financials} sourceCheckedAt={financialCheck} /> : page === 'risk' ? <MarketRisk /> : <Outlook financials={financials} sourceCheckedAt={financialCheck} />}</main>
    <footer className="footer"><span className="footer-brand">AI Money Flow</span><p>Independent financial research.<br />Educational use · not investment advice.</p><span>Capital. Risk. Perspective.</span><button type="button" className="text-button" onClick={() => dialog.current?.showModal()}>Sources & limitations</button></footer>
    <dialog ref={dialog} className="methodology-dialog" aria-labelledby="sources-title"><div className="dialog-header"><span className="eyebrow">Research notebook</span><button type="button" className="outline-button" onClick={() => dialog.current?.close()}>Close</button></div>
      <h2 id="sources-title">Evidence, with context.</h2><p>Capital Flow uses validated static financial statements with exact periods and record-level sources. Outlook calculates quarterly scenarios from a verified historical baseline. The Market Risk engine is tested; production results await authorized equity history.</p>
      <Note title="Financial sources" open><p><a href="https://www.sec.gov/search-filings/edgar-application-programming-interfaces" target="_blank" rel="noreferrer">SEC EDGAR Company Facts</a> for consolidated statements; source-cited official disclosures for manually verified NVIDIA Data Center revenue. Quarterly cash flows are normalized from cumulative reports with input lineage preserved.</p></Note>
      <Note title="Source freshness & publication" open>
        {sources.error && <p>{sources.error}</p>}
        {sourceStatus ? <><dl className="provenance-list"><dt>SEC reporting periods</dt><dd>{Object.entries(sourceStatus.sec.latest_periods).map(([issuer, end]) => `${issuer}: ${end}`).join(' · ')}</dd><dt>SEC source check</dt><dd>{sourceStatus.sec.checked_at}</dd><dt>Latest FRED observation</dt><dd>{sourceStatus.fred.latest_observation_date}</dd><dt>FRED source check</dt><dd>{sourceStatus.fred.checked_at}</dd><dt>Data Center manual verification</dt><dd>{sourceStatus.nvidia_data_center.manual_verified_at} · reporting period {sourceStatus.nvidia_data_center.latest_period}</dd></dl>
          {(datasetIsStale(sourceStatus.sec.checked_at) || datasetIsStale(sourceStatus.fred.checked_at)) && <p className="data-warning">A source check is overdue (&gt;72 hours). The previous validated release remains available.</p>}
          {(viewTime - Date.parse(sourceStatus.fred.latest_observation_date) > 7 * 86400000 || Object.values(sourceStatus.sec.latest_periods).some(end => viewTime - Date.parse(end) > 150 * 86400000) || viewTime - Date.parse(sourceStatus.nvidia_data_center.latest_period) > 150 * 86400000) && <p className="data-warning">Some reporting periods or observations are older than the review threshold. A recent source check does not make those observations newer.</p>}
        </> : <p>Source status is unavailable or does not match the loaded financial dataset. Original reporting and retrieval dates remain in the source evidence.</p>}
        <p>Last successful data publication (release completion): {sources.published ?? 'Not confirmed — publication may be pending or its status unavailable.'}</p><p className="small-copy">Source checks are separate from reporting dates. Data Center disclosures require manual verification. Publication completion is confirmed by the public GitHub release workflow; it is never inferred from retrieval or build time.</p>
      </Note>
      <Note title="Market data & rates"><p>A licensed adjusted-price provider is not yet selected. <a href="https://fred.stlouisfed.org/series/DGS3MO" target="_blank" rel="noreferrer">FRED DGS3MO</a> annual yield data are available as a separate validated snapshot; no risk statistics are connected. Public redistribution rights remain a release gate.</p></Note>
      <Note title="Provenance legend"><dl className="provenance-list"><dt>Reported</dt><dd>Directly disclosed in a source document.</dd><dt>Calculated</dt><dd>Derived from identified source records and a documented formula.</dd><dt>Assumption</dt><dd>A user input or clearly identified illustrative scenario.</dd><dt>UI preview</dt><dd>Synthetic drawing fixtures. Never a research finding.</dd></dl></Note>
      <Note title="Data-state presentation preview"><p>These are simulated component states, not live source status.</p><Segments label="Data-state preview" options={['Unavailable', 'Loading', 'Error', 'Stale']} value={statusPreview} onChange={setStatusPreview} /><div className={`state-preview state-${statusPreview.toLowerCase()}`} role="status"><strong>{statusPreview} · simulated</strong><p>{({ Unavailable: 'No verified dataset has been connected.', Loading: 'Checking a dataset… production loading is not connected.', Error: 'Example: the dataset could not be read. Existing validated data would be retained.', Stale: 'Example: a prior dataset is available, but its source check is overdue.' })[statusPreview]}</p></div></Note>
      <p className="small-copy">{financials.status === 'ready' ? `Financial snapshot ${financials.data.dataset_version} · source check ${financials.data.last_successful_update}.` : 'Financial dataset not yet available.'} No equity prices or risk statistics are connected. Outlook outputs are conditional scenarios.</p>
    </dialog>
  </div>
}
