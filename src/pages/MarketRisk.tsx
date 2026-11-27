import { useState } from 'react'
import { EmptyState, Note, Segments, SeriesToggles, Slider } from '../components/Controls'
import { Intro, ResearchRail, SourceLine, Takeaway } from '../components/Editorial'
import { PreviewChart } from '../components/PreviewChart'
import { companyColors } from '../fixtures/preview'
import { DEFAULT_WEIGHTS, updateWeight } from '../lib/uiState'

export function MarketRisk() {
  const [period, setPeriod] = useState('3Y')
  const [visible, setVisible] = useState(['NVDA', 'SOXX', 'SPY'])
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
  return <>
    <Intro section="Risk" title="What is the price of exposure?" subtitle="Comparing return, volatility, and concentration across NVIDIA, semiconductors, and the broader market."
      note="Higher returns do not tell the whole story. The question is how much uncertainty an investor takes on, and whether combining exposures changes that risk." />
    <div className="research-layout">
      <ResearchRail title="Does the return justify the risk?" caveat="Historical estimates describe a sample. They are not forecasts, and overlapping exposures can limit diversification."><p>NVDA represents a single company. SOXX gives a semiconductor-sector lens. SPY provides a broad U.S. equity benchmark.</p><p>Use a common observation window to make the comparison meaningful.</p></ResearchRail>
      <div className="research-main">
        <div className="section-heading"><p className="eyebrow">Historical performance</p><Segments label="Market period" options={['3M', '1Y', '3Y', 'Max']} value={period} onChange={setPeriod} /></div>
        <SeriesToggles names={['NVDA', 'SOXX', 'SPY']} selected={visible} onChange={setVisible} colors={companyColors} />
        <p className="selection-status" role="status">{period} selected · preview periods are fictional, not historical dates.</p>
        <div className="risk-top"><PreviewChart title="Three exposures. Different paths." subtitle="Cumulative return chart layout — no actual return series" series={visible} count={period === '3M' ? 4 : period === '1Y' ? 6 : period === '3Y' ? 10 : 12} />
          <section className="metrics-panel"><p className="eyebrow">Risk & return summary</p><p className="section-caption">Verified observations required</p>
            <div className="table-scroll"><table><caption className="sr-only">Risk metrics unavailable until licensed data is connected</caption><thead><tr><th scope="col">Asset</th><th scope="col">Return</th><th scope="col">Volatility</th><th scope="col">Sharpe</th><th scope="col">Beta</th></tr></thead><tbody>{['NVDA', 'SOXX', 'SPY'].map(ticker => <tr key={ticker}><th scope="row"><span className="swatch" style={{ background: companyColors[ticker] }} />{ticker}</th>{['return', 'vol', 'sharpe', 'beta'].map(metric => <td key={metric}><span aria-label="Unavailable">—</span></td>)}</tr>)}</tbody></table></div>
            <p className="data-warning">Public display rights and corporate-action adjustments must be validated before publication.</p>
          </section>
        </div>
        <SourceLine market />
        <div className="risk-bottom">
          <section className="portfolio-panel"><div className="section-heading"><p className="eyebrow">Portfolio allocation</p><button type="button" className="text-button" onClick={() => setWeights([...DEFAULT_WEIGHTS])}>Reset allocation</button></div>
            <h2>Find your balance.</h2><p className="section-caption">Illustrative weights · long-only · no recommendation</p>
            <Slider label="NVDA weight" value={weights[0]} min={0} max={100} onChange={v => setWeights(w => updateWeight(w, 0, v))} />
            <Slider label="SOXX weight" value={weights[1]} min={0} max={100} onChange={v => setWeights(w => updateWeight(w, 1, v))} />
            <div className="auto-weight"><span>SPY <small>Auto-balancing remainder</small></span><output aria-label="SPY weight">{weights[2]}%</output></div>
            <div className="allocation-strip" aria-hidden="true">{weights.map((weight, i) => <span key={i} style={{ width: `${weight}%`, background: companyColors[['NVDA', 'SOXX', 'SPY'][i]] }} />)}</div>
            <div className="allocation-total" role="status"><span>Total allocation</span><strong data-testid="allocation-total">{weights.reduce((a, b) => a + b, 0)}%</strong></div>
            <p className="small-copy">Changing a weight may reduce the other adjustable weight to preserve 100%. Risk and return outputs await validated data and Phase 3 models.</p>
          </section>
          <section className="frontier-panel"><p className="eyebrow">Efficient frontier</p><h2>The risk–return trade-off</h2><div className="frontier-placeholder"><span className="frontier-y">Return proxy</span><EmptyState title="Model not connected">A feasible-portfolio scatter belongs here. An efficient frontier will only appear if optimization is implemented and tested.</EmptyState><span className="frontier-x">Volatility / risk</span></div><p className="small-copy">Current allocation: NVDA {weights[0]}% / SOXX {weights[1]}% / SPY {weights[2]}%. No optimized portfolio is implied.</p></section>
          <section className="explanations"><p className="eyebrow">Explain the metric</p>
            <Note title="Sharpe ratio" open><code>Annualized mean excess return / annualized volatility</code><p>Historical excess return per unit of variability. A higher sample estimate does not guarantee better future performance.</p></Note>
            <Note title="Volatility"><code>Sample daily standard deviation × √252</code><p>A measure of return variability. It treats upside and downside moves alike.</p></Note>
            <Note title="Beta"><code>Cov(asset, SPY) / Var(SPY)</code><p>Historical sensitivity to the benchmark, measured on aligned daily returns.</p></Note>
            <Note title="Correlation"><p>Co-movement on a scale from −1 to +1. Correlations can change, especially in stressed markets.</p></Note>
            <Note title="Efficient frontier"><p>A model-dependent set of portfolios with the greatest mean-return proxy for each level of risk. No frontier is estimated in Phase 1.</p></Note>
          </section>
        </div>
      </div>
    </div><Takeaway>Allocation controls are interactive; investment outcomes are intentionally unavailable until licensed data and tested models are connected.</Takeaway>
  </>
}
