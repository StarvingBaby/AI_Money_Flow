import { useState } from 'react'
import { EmptyState, MetricHelp, Note, Segments, Slider } from '../components/Controls'
import { Intro, Takeaway } from '../components/Editorial'
import { presets, type Scenario } from '../lib/uiState'

export function Outlook() {
  const [values, setValues] = useState<Scenario>({ ...presets.Base })
  const [selected, setSelected] = useState('Base')
  const choose = (name: string) => {
    setSelected(name)
    setValues({ ...presets[name as keyof typeof presets] })
  }
  const change = (key: keyof Scenario, value: number) => { setSelected('Custom'); setValues(v => ({ ...v, [key]: value })) }
  return <>
    <Intro section="Outlook" title="What happens next?" subtitle="Explore the assumptions behind NVIDIA’s next year of revenue and cash generation."
      note="A scenario is a way to ask better questions, not to claim certainty. Separate the facts we can verify from the assumptions we choose to make." />
    <div className="outlook-layout">
      <aside className="assumptions-panel"><p className="eyebrow">Your assumptions <MetricHelp title="Scenario assumptions">Growth, free cash flow margin and discount rate are user assumptions. They are not company guidance. The eventual model discounts just one year of cash flow and does not estimate equity value.</MetricHelp></p><h2>Change the lens.</h2><p>Choose a preset, then adjust each input. All preset values are illustrative UI assumptions.</p>
        <div className="assumption-badge">Assumption · not company guidance</div>
        <Slider label="Annual revenue growth" description="Applied to the latest verified TTM baseline in a later phase." value={values.growth} min={-50} max={100} onChange={v => change('growth', v)} />
        <Slider label="Free cash flow margin" description="Assumed FCF as a share of next-year revenue." value={values.margin} min={-20} max={80} onChange={v => change('margin', v)} />
        <Slider label="Discount rate" description="Assumed effective annual rate; not an estimated WACC." value={values.discount} min={0} max={30} onChange={v => change('discount', v)} />
        <button type="button" className="outline-button full-width" onClick={() => choose('Base')}>Reset to Base case</button>
        <p className="small-copy">Bounds are interface limits, not confidence intervals. No forecast calculations run in this prototype.</p>
      </aside>
      <div className="outlook-main"><div className="scenario-bar"><div><p className="eyebrow">Scenario playground</p><h2>One year. Three perspectives.</h2></div><Segments label="Scenario" options={['Bear', 'Base', 'Bull']} value={selected} onChange={choose} /></div>
        <div className="scenario-context" role="status"><strong>{selected} assumptions</strong><span>Growth {values.growth}%</span><span>FCF margin {values.margin}%</span><span>Discount rate {values.discount}%</span></div>
        <div className="scenario-grid"><section className="scenario-visual"><div className="chart-heading"><div><h2>Revenue & free cash flow</h2><p>One-year scenario visualization</p></div><span className="small-label">Verified baseline pending</span></div>
          <div className="scenario-empty"><EmptyState title="The baseline comes first.">A verified trailing-twelve-month revenue baseline is needed before projecting cash generation. Your assumptions are saved in this view; no forecast is being calculated.</EmptyState></div>
          <div className="model-steps"><span>Verified TTM revenue</span><span aria-hidden="true">×</span><span>Your assumptions</span><span aria-hidden="true">=</span><span>Modeled next year</span></div>
        </section>
          <aside className="results-panel glass"><p className="eyebrow">Results / next 12 months</p>{[
            ['Revenue', 'Requires verified TTM revenue'], ['Free cash flow', 'Requires a modeled revenue baseline'], ['Present value of FCF', 'One year only · not equity value'],
          ].map(([title, description]) => <div className="result-row" key={title}><span>{title}</span><strong aria-label={`${title} unavailable`}>—</strong><small>{description}</small></div>)}<p className="small-copy">No target price. No terminal value. No implied investment recommendation.</p></aside></div>
        <section className="methodology"><p className="eyebrow">How this will be calculated</p>
          <Note title="Revenue: start from the facts" open><p>Sum four consecutive, validated quarters of NVIDIA revenue, then apply your annual growth assumption.</p><code>Revenue next year = TTM revenue × (1 + g)</code></Note>
          <Note title="Free cash flow: apply the assumed margin"><p>The margin is a user assumption, distinct from a reported historical margin.</p><code>FCF next year = revenue next year × m</code></Note>
          <Note title="Present value: discount one year of cash flow"><p>Assume a single year-end cash flow. This is not a full discounted cash flow valuation or a company equity value.</p><code>PV of next-year FCF = FCF next year / (1 + r)</code></Note>
          <Note title="Sources, limits & assumption provenance"><p>Preset values are intentionally illustrative. Historical facts will come from official filings, with exact periods and record-level source links. Source connection and numerical models remain deferred.</p><a href="https://investor.nvidia.com/financial-info/financial-reports-and-sec-filings/default.aspx" target="_blank" rel="noreferrer">Planned source: NVIDIA filings</a></Note>
        </section>
      </div>
    </div><Takeaway>The useful question is sensitivity: which assumptions matter most? Verified outputs and sensitivity analysis arrive after the financial baseline is validated.</Takeaway>
  </>
}
