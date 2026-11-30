import { useState } from 'react'
import { EmptyState, MetricHelp, Note, Segments, Slider } from '../components/Controls'
import { Intro, Takeaway } from '../components/Editorial'
import { FinancialEvidence } from '../components/FinancialEvidence'
import { OutlookChart } from '../components/OutlookChart'
import { presets, type Scenario } from '../lib/uiState'
import { buildOutlookBaseline, outlookSensitivity, projectOutlook, scenarioBounds } from '../lib/outlook'
import { datasetIsStale, formatUsd } from '../lib/financialData'
import type { FinancialState } from '../types/financials'

const billions = (value: number) => `${value < 0 ? '−' : ''}$${(Math.abs(value) / 1e9).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}bn`
const parameterNames = { growth: 'Annual run-rate growth', margin: 'FCF margin', discount: 'Annual discount rate' }

export function Outlook({ financials, sourceCheckedAt }: { financials: FinancialState; sourceCheckedAt?: string }) {
  const [values, setValues] = useState<Scenario>({ ...presets.Base })
  const [selected, setSelected] = useState('Base')
  const choose = (name: string) => { setSelected(name); setValues({ ...presets[name as keyof typeof presets] }) }
  const change = (key: keyof Scenario, value: number) => { setSelected('Custom'); setValues(v => ({ ...v, [key]: value })) }
  const data = financials.status === 'ready' ? financials.data : null
  const result = data ? buildOutlookBaseline(data) : null
  const baseline = result?.status === 'ready' ? result.baseline : null
  const projection = baseline ? projectOutlook(baseline.revenue, values) : null
  const model = projection?.status === 'ready' ? projection : null
  const sensitivity = baseline ? outlookSensitivity(baseline.revenue, values) : []
  return <>
    <Intro section="Outlook" edition="Conditional scenario analysis" title="What happens next?" subtitle="Explore the assumptions behind NVIDIA’s next four quarters of revenue and cash generation."
      note="A scenario asks what follows from stated assumptions. Historical inputs are source-traceable; projected cash flows are calculated scenarios, not company guidance." />
    <div className="outlook-layout">
      <aside className="assumptions-panel"><p className="eyebrow">Your assumptions <MetricHelp title="Scenario assumptions">Annual growth and discount rates are effective annual assumptions, converted to equivalent quarterly rates. The FCF margin is assumed constant. Presets are illustrative, not fitted estimates or investment advice.</MetricHelp></p><h2>Change the lens.</h2><p>Choose a preset, then adjust each input. All forward assumptions are illustrative.</p>
        <div className="assumption-badge">Assumption · not company guidance</div>
        <Slider label="Annual revenue growth" description="Annualized growth of the TTM/4 quarterly run rate; compounded quarterly." value={values.growth} {...scenarioBounds.growth} onChange={v => change('growth', v)} />
        <Slider label="Free cash flow margin" description="Assumed share of each projected quarter’s revenue; constant across four quarters." value={values.margin} {...scenarioBounds.margin} onChange={v => change('margin', v)} />
        <Slider label="Discount rate" description="Effective annual assumption, converted to quarterly; not estimated WACC or FRED yield." value={values.discount} {...scenarioBounds.discount} onChange={v => change('discount', v)} />
        <button type="button" className="outline-button full-width" onClick={() => choose('Base')}>Reset to Base case</button>
        <p className="small-copy">Bounds are interface limits, not confidence intervals. Numeric drafts commit on Enter or blur.</p>
      </aside>
      <div className="outlook-main"><div className="scenario-bar"><div><p className="eyebrow">Scenario playground</p><h2>One year. Three perspectives.</h2></div><Segments label="Scenario" options={['Bear', 'Base', 'Bull']} value={selected} onChange={choose} /></div>
        <div className="scenario-context" role="status"><strong>{selected} assumptions</strong><span>Growth {values.growth}%</span><span>FCF margin {values.margin}%</span><span>Discount rate {values.discount}%</span></div>
        {financials.status === 'loading' && <p className="data-warning">Loading verified NVIDIA baseline…</p>}
        {financials.status === 'error' && <div className="data-warning" role="alert">NVIDIA baseline unavailable. {financials.message}</div>}
        {result?.status === 'unavailable' && <div className="data-warning" role="alert">{result.reason}</div>}
        {projection?.status === 'unavailable' && <div className="data-warning" role="alert">{projection.reason}</div>}
        {baseline && <section className="outlook-baseline" aria-label="Derived historical baseline"><p className="eyebrow">Calculated historical baseline · consolidated NVIDIA</p><h2>Four quarters, one starting point.</h2><p>{baseline.start} – {baseline.end} · four consecutive fiscal quarters</p>
          <dl className="baseline-metrics">{[['TTM Revenue', baseline.revenue], ['TTM Operating cash flow', baseline.operatingCashFlow], ['TTM Cash CapEx', baseline.cashCapex], ['TTM Free cash flow', baseline.freeCashFlow]].map(([label, value]) => <div key={String(label)}><dt>{label}</dt><dd><span aria-label={String(label)} title={formatUsd(Number(value))}>{billions(Number(value))}</span></dd></div>)}<div><dt>Historical FCF margin</dt><dd><span aria-label="Historical FCF margin">{(baseline.fcfMargin * 100).toFixed(2)}%</span></dd></div></dl>
          <p className="small-copy">Model origin: {baseline.end}, not today. Q+1–Q+4 are relative modeled quarters, not verified future fiscal dates. Data Center revenue is excluded, including newer disclosures.</p>
          <p className="small-copy">Cash CapEx includes certain intangible-asset purchases. Historical FCF uses OCF minus this cash CapEx and can differ from NVIDIA’s company-defined FCF.</p>
          {baseline.end !== baseline.latestConsolidatedEnd && <p className="data-warning">Using the latest complete window ending {baseline.end}. Newer consolidated records through {baseline.latestConsolidatedEnd} cannot form a valid complete baseline.</p>}
          {datasetIsStale(sourceCheckedAt ?? baseline.checkedAt) && <p className="data-warning">The financial source check is overdue (&gt;72 hours). These scenarios use the dated snapshot, not a current-source refresh.</p>}
        </section>}
        <div className="scenario-grid">{model ? <OutlookChart projection={model} /> : <section className="scenario-visual"><h2>Revenue & free cash flow</h2><div className="scenario-empty"><EmptyState title="A complete baseline comes first.">Four consecutive valid consolidated quarters are required. Results stay unavailable until those inputs are verified.</EmptyState></div></section>}
          <aside className="results-panel glass" aria-live="polite" aria-atomic="true"><p className="eyebrow">Calculated / four modeled quarters</p>{[
            ['Revenue', model?.revenue, 'Sum of four projected quarterly revenues'], ['Free cash flow', model?.fcf, 'Assumed margin × each projected quarterly revenue'], ['Present value of FCF', model?.presentValue, 'Sum of four quarter-end discounted cash flows'],
          ].map(([title, amount, description]) => <div className="result-row" key={String(title)}><span>{title}</span><strong><span aria-label={typeof amount === 'number' ? `Projected ${title}` : `${title} unavailable`}>{typeof amount === 'number' ? billions(amount) : '—'}</span></strong><small>{description}</small></div>)}<p className="small-copy">Four-quarter cash-flow PV only. This is neither enterprise value nor equity value. No terminal value, stock-price target or investment recommendation.</p></aside></div>
        {model && <p className="small-copy">Equivalent quarterly growth: {(model.quarterlyGrowthRate * 100).toFixed(3)}%. Quarterly discount rate: {(model.quarterlyDiscountRate * 100).toFixed(3)}%. Projected four-quarter revenue change versus TTM: {(model.growthVsTTM * 100).toFixed(2)}%. This total-period change differs from the annualized run-rate growth input.</p>}
        {baseline && <Note title="Sensitivity: vary one assumption at a time"><p>Each row shifts one input by ±5 percentage points, clipped to its bounds; all other inputs stay fixed. Each cell shows the actual assumption and four-quarter FCF PV. A discount-rate increase moves negative cash-flow PV toward zero.</p><div className="table-scroll"><table><caption>Calculated local sensitivity · four-quarter FCF present value</caption><thead><tr><th scope="col">Input</th><th scope="col">Lower</th><th scope="col">Current</th><th scope="col">Higher</th></tr></thead><tbody>{sensitivity.map(row => <tr key={row.key}><th scope="row">{parameterNames[row.key]}</th>{row.cases.map((cell, index) => <td key={index}>{cell.value}%<br />{cell.result.status === 'ready' ? billions(cell.result.presentValue) : 'Unavailable'}</td>)}</tr>)}</tbody></table></div></Note>}
        <section className="methodology"><p className="eyebrow">How this is calculated</p>
          <Note title="Revenue: compound the quarterly run rate" open><p>TTM revenue sums four valid consolidated quarters. We smooth seasonality by starting from their average quarterly revenue, not the latest quarter. Growth is an effective annual run-rate assumption.</p><code>R0 = TTM revenue / 4; gq = (1 + g)^(1/4) − 1</code><code>Revenue_q = R0 × (1 + gq)^q, q = 1…4</code><p>The four-quarter revenue sum is not TTM × (1 + g). Q+4’s quarterly run rate is R0 × (1 + g); no quarterly seasonality or fiscal-date forecast is inferred.</p></Note>
          <Note title="Free cash flow: distinguish history and assumptions"><code>Historical FCF = OCF − cash CapEx; historical margin = TTM FCF / TTM revenue</code><code>Projected FCF_q = Revenue_q × assumed margin</code><p>Historical metrics are calculated from source records; the forward margin is an illustrative assumption. Negative FCF is allowed. We do not separately forecast OCF or CapEx.</p><p>NVIDIA cash CapEx includes certain intangible-asset purchases. This simplified FCF may differ from company-defined FCF. {baseline?.capexNote}</p></Note>
          <Note title="Present value: convert the annual discount rate"><code>rq = (1 + r)^(1/4) − 1</code><code>PV = Σ(q=1…4) FCF_q / (1 + rq)^q</code><p>Cash flows occur at equal quarter ends, 0.25, 0.5, 0.75 and 1 year after the baseline. An annual 12% assumption converts to approximately 2.874% per quarter; it is not 12% each quarter. Discounting starts at Q+1, not time zero.</p><p>No terminal value, net-debt adjustment or share count is included. This cash-flow PV does not value NVIDIA’s business or shares.</p></Note>
          <Note title="Sources, limits & assumption provenance"><p>Historical inputs: SEC Company Facts, using the source snapshot’s latest available filed values rather than point-in-time vintages. TTM metrics and scenario outputs are calculated; Bull/Base/Bear parameters are illustrative, not guidance or data-driven estimates. The model does not incorporate newer Data Center figures or extrapolate them to consolidated results.</p>{baseline && <p>Dataset {baseline.datasetVersion} · financial source check {sourceCheckedAt ?? baseline.checkedAt}. The source dates remain unchanged.</p>}<a href={`${import.meta.env.BASE_URL}data/financials.json`}>Download source-traceable financial JSON</a></Note>
          {data && baseline && <Note title="Baseline financial records & original source evidence"><FinancialEvidence data={data} records={baseline.records} /></Note>}
        </section>
      </div>
    </div><Takeaway>{model ? `Under the current illustrative assumptions, four modeled quarters produce ${billions(model.revenue)} of revenue and ${billions(model.fcf)} of free cash flow. Their quarter-end discounted FCF totals ${billions(model.presentValue)}. These are conditional calculations, not predictions or investment recommendations.` : 'A scenario requires complete historical inputs. Missing observations remain unavailable.'}</Takeaway>
  </>
}
