import { useState } from 'react'
import { EmptyState, MetricHelp, Note, Segments, SeriesToggles } from '../components/Controls'
import { Intro, ResearchRail, Takeaway } from '../components/Editorial'
import { FinancialChart, type ChartRow } from '../components/FinancialChart'
import { FinancialEvidence } from '../components/FinancialEvidence'
import { companyColors } from '../lib/companyColors'
import { datasetIsStale, matchedRatio } from '../lib/financialData'
import type { FinancialState, Issuer } from '../types/financials'

const metrics = ['Cash CapEx', 'CapEx / Revenue', 'OCF / CapEx'] as const
const flowNotes = [
  'Microsoft, Alphabet and Meta generate operating cash and can also draw on cash reserves or financing. Cash coverage is a proxy for internal funding capacity.',
  'Cash purchases of property and equipment span compute, networks, buildings and other assets. Total CapEx is not a direct measure of AI or GPU spending.',
  'NVIDIA Data Center revenue reflects supplier business activity. Public reports do not trace the selected companies’ exact payments to NVIDIA.',
]

const issuerByName: Record<string, Issuer> = { Microsoft: 'MSFT', Alphabet: 'GOOGL', Meta: 'META' }

export function CapitalFlow({ financials, sourceCheckedAt }: { financials: FinancialState; sourceCheckedAt?: string }) {
  const [metric, setMetric] = useState<typeof metrics[number]>('Cash CapEx')
  const [period, setPeriod] = useState('3Y')
  const [companies, setCompanies] = useState(['Microsoft', 'Alphabet', 'Meta'])
  const [activeFlow, setActiveFlow] = useState(0)
  const dataset = financials.status === 'ready' ? financials.data : null
  const allRecords = dataset?.records ?? []
  const count = period === '1Y' ? 4 : period === '3Y' ? 12 : 20
  const selectedIssuers = companies.map(name => issuerByName[name])
  const ends = [...new Set(allRecords.filter(r => selectedIssuers.includes(r.issuer) && r.metric === 'revenue').map(r => r.period_end))].sort().slice(-count)
  const lookup = new Map(allRecords.map(r => [r.record_id, r]))
  const rows: ChartRow[] = ends.map(date => {
    const values: ChartRow = { date }
    for (const name of companies) {
      const issuer = issuerByName[name]
      const capex = lookup.get(`${issuer}:cash_capex:${date}`)
      const revenue = lookup.get(`${issuer}:revenue:${date}`)
      const ocf = lookup.get(`${issuer}:operating_cash_flow:${date}`)
      values[name] = metric === 'Cash CapEx' ? (capex?.value === null || capex?.value === undefined ? null : capex.value / 1e9) : metric === 'CapEx / Revenue' ? matchedRatio(capex, revenue, 100) : matchedRatio(ocf, capex)
    }
    return values
  })
  const dc = allRecords.filter(r => r.metric === 'data_center_revenue').sort((a, b) => a.period_end.localeCompare(b.period_end)).slice(-count)
  const disclosures = dc.filter(r => r.value !== null)
  const definition = [...new Set(disclosures.map(r => r.definition_version))].join(', ') || 'Unavailable'
  const verificationDates = [...new Set(disclosures.map(r => r.manual_verified_at))].sort()
  const dcRows = dc.map(r => ({ date: r.period_end, NVIDIA: r.value === null ? null : r.value / 1e9 }))
  const nvdaEnds = [...new Set(allRecords.filter(r => r.issuer === 'NVDA' && r.metric === 'revenue').map(r => r.period_end))].sort().slice(-count)
  const cashRows: ChartRow[] = nvdaEnds.map(date => {
    const row: ChartRow = { date }
    for (const key of ['revenue', 'operating_cash_flow', 'cash_capex', 'free_cash_flow']) {
      const record = lookup.get(`NVDA:${key}:${date}`)
      row[key] = record?.value === null || record?.value === undefined ? null : record.value / 1e9
    }
    return row
  })
  const evidence = allRecords.filter(r => selectedIssuers.includes(r.issuer) ? ends.includes(r.period_end) : r.issuer === 'NVDA' && (nvdaEnds.includes(r.period_end) || dc.some(s => s.record_id === r.record_id)))
  return <>
    <Intro section="Capital" title="Where does the AI money go?" subtitle="Following the investment cycle, from cloud balance sheets to infrastructure and its suppliers."
      note="Spending is visible. Its ultimate return is harder to isolate. We examine investment, cash generation, and the limits of what public filings can tell us." />
    <div className="research-layout">
      <ResearchRail title="Who funds the buildout. Who captures the growth?" caveat="A relationship is not a receipt. Hyperscaler CapEx cannot be read as dollars paid to NVIDIA.">
        <p>Start with the companies financing infrastructure. Compare their cash investment and operating cash flow, then examine NVIDIA’s revenue and cash conversion.</p>
      </ResearchRail>
      <div className="research-main">
        <section className="flow-section" aria-labelledby="flow-title"><p id="flow-title" className="eyebrow">The capital relationship</p>
          <div className="flow-diagram" role="group" aria-label="Explore conceptual capital relationships">
            {['Hyperscalers', 'AI Infrastructure', 'NVIDIA'].map((name, i) => <div className="flow-step" key={name}>
              {i > 0 && <span className="flow-arrow" aria-hidden="true">→</span>}
              <button type="button" className={`flow-node flow-${i}`} aria-pressed={activeFlow === i} onClick={() => setActiveFlow(i)}>
                <span className="flow-icon" aria-hidden="true">{['◫', '▤', '▣'][i]}</span><span><strong>{name}</strong><small>{['Microsoft · Alphabet · Meta', 'Compute · networks · facilities', 'Data Center business'][i]}</small></span>
              </button></div>)}
          </div><p className="flow-caption" aria-live="polite">{flowNotes[activeFlow]}</p><span className="small-label">Conceptual relationship · no direct payment attribution</span>
        </section>
        <div className="toolbar"><div><span className="control-label">Explore metric <MetricHelp title="Cash-flow metrics">Cash CapEx is cash spent on property and equipment. CapEx / revenue measures investment intensity. OCF / CapEx compares operating cash generation with cash investment. Verified, matched-period values are required before calculating these ratios.</MetricHelp></span><Segments label="Financial metric" options={metrics} value={metric} onChange={setMetric} /></div>
          <div><span className="control-label">Quarterly history</span><Segments label="Capital period" options={['1Y', '3Y', '5Y']} value={period} onChange={setPeriod} /></div></div>
        <div className="chart-settings"><SeriesToggles names={['Microsoft', 'Alphabet', 'Meta']} selected={companies} onChange={setCompanies} colors={companyColors} /></div>
        <p className="selection-status" role="status">{metric} selected · {period} window (up to {count} latest reported quarters) · {companies.length} companies visible. {metric !== 'Cash CapEx' && 'Ratios are calculated from matched quarterly inputs.'}</p>
        {financials.status === 'loading' && <div className="data-message" role="status">Loading validated financial statements…</div>}
        {financials.status === 'error' && <div className="data-message" role="alert"><EmptyState title="Financial data is unavailable">{financials.message} No illustrative fallback is used. Reload the page to retry.</EmptyState></div>}
        {dataset && <>
          {datasetIsStale(sourceCheckedAt ?? dataset.last_successful_update) && <p className="data-warning" role="note">This financial snapshot was checked more than 72 hours ago. Values retain their original reporting dates; the source check is overdue.</p>}
          <div className="two-charts">
            <FinancialChart title={`Hyperscaler ${metric === 'Cash CapEx' ? 'investment' : metric}`} subtitle={`${companies.join(', ') || 'No companies selected'} · cash PPE only`} rows={rows} series={companies.map(name => ({ key: name, label: name, color: companyColors[name] }))} unit={metric === 'Cash CapEx' ? '$bn' : metric === 'CapEx / Revenue' ? '%' : 'x'} area={metric === 'Cash CapEx'} />
            <FinancialChart title="NVIDIA Data Center revenue" subtitle="Official market-platform disclosure · manually verified" rows={dcRows} series={[{ key: 'NVIDIA', label: 'Data Center', color: companyColors.NVIDIA }]} unit="$bn" />
          </div>
          <div className="source-line"><span>SEC Company Facts + NVIDIA IR · USD</span><span>Source check: {sourceCheckedAt ?? dataset.last_successful_update}</span><a href={`${import.meta.env.BASE_URL}data/financials.json`} target="_blank" rel="noreferrer">Download source-traceable JSON</a></div>
          <Note title="Coverage, definitions & data-quality notes"><ul>{Object.entries(dataset.coverage).map(([issuer, info]) => <li key={issuer}><strong>{issuer}</strong>: {info.quarters} quarters, {info.from} through {info.through}. {info.capex_note}</li>)}</ul><p>Data Center coverage: {dc.filter(r => r.value !== null).length} verified observations in this window; {dc.find(r => r.value !== null)?.period_end ?? 'N/A'} through {dc.filter(r => r.value !== null).at(-1)?.period_end ?? 'N/A'}. Definition: {definition}. Manual verification: {verificationDates.join('; ') || 'N/A'}.</p><ul>{dataset.warnings.map(note => <li key={note}>{note}</li>)}</ul><p>Missing observations remain N/A. Series keep exact quarter end dates; NVIDIA fiscal quarters are not silently aligned to calendar quarters. Stacked CapEx represents selected-company cash spending, not payments to NVIDIA.</p></Note>
          <Note title="NVIDIA cash conversion — research view"><FinancialChart title="From revenue to cash" subtitle="NVIDIA CapEx includes intangible purchases; see comparability exception" rows={cashRows} series={['revenue', 'operating_cash_flow', 'cash_capex', 'free_cash_flow'].map(key => ({ key, label: key.replaceAll('_', ' '), color: companyColors[key] }))} unit="$bn" /><p className="small-copy">Free cash flow is calculated as operating cash flow minus cash CapEx. It differs from NVIDIA’s company-defined FCF, which also subtracts separate principal payments.</p></Note>
          <Note title="Financial records & original source evidence"><FinancialEvidence data={dataset} records={evidence} /></Note>
        </>}
        <Note title="How to read this comparison"><p>Cash CapEx means cash purchases of property and equipment, excluding noncash additions and finance-lease principal unless explicitly stated. Operating cash flow measures internally generated cash, not its precise use.</p><p>Company fiscal quarters must be reconciled to exact reporting dates. NVIDIA’s fiscal dates remain visible; similarly named quarters are not automatically comparable.</p><code>CapEx intensity = cash CapEx / revenue</code><code>Cash coverage = operating cash flow / cash CapEx</code></Note>
      </div>
    </div>
    <Takeaway>Reported financial statements show cash investment and supplier revenue, not a literal transfer of funds. Fiscal timing, non-AI assets and CapEx definitions limit direct comparisons.</Takeaway>
  </>
}
