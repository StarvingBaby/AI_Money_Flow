import { useState } from 'react'
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState, Slider } from './Controls'
import { DEFAULT_WEIGHTS, updateWeight, type Weights } from '../lib/uiState'
import { portfolioMoments, portfolioReturns, historicalSharpe, annualizedMeanReturn } from '../lib/quant'
import type { MarketAnalysis } from '../lib/riskData'
import { companyColors } from '../lib/companyColors'

const percent = (value: number | null) => value === null ? 'Unavailable' : `${(value * 100).toFixed(2)}%`
const ratio = (value: number | null) => value === null ? 'Unavailable' : value.toFixed(3)
export function PortfolioSimulator({ analysis, reason }: { analysis: MarketAnalysis | null; reason: string }) {
  const [weights, setWeights] = useState<Weights>(() => [...DEFAULT_WEIGHTS])
  const fractions = weights.map(w => w / 100)
  const moments = analysis ? portfolioMoments(fractions, analysis.means, analysis.covariance) : null
  const sharpe = analysis && analysis.riskFree.status === 'ready' ? historicalSharpe(portfolioReturns(analysis.columns, fractions), analysis.riskFree.values) : null
  const equal = analysis ? portfolioMoments([1/3, 1/3, 1/3], analysis.means, analysis.covariance) : null
  const equalSharpe = analysis?.riskFree.status === 'ready' ? historicalSharpe(portfolioReturns(analysis.columns, [1/3,1/3,1/3]), analysis.riskFree.values) : null
  const plot = (p: { volatility: number; annualizedMean: number }) => ({ risk: p.volatility * 100, mean: p.annualizedMean * 100 })
  return <>
    <section className="portfolio-panel"><div className="section-heading"><p className="eyebrow">Portfolio allocation</p><button type="button" className="text-button" onClick={() => setWeights([...DEFAULT_WEIGHTS])}>Reset allocation</button></div>
      <h2>Find your balance.</h2><p className="section-caption">Illustrative weights · long-only · no recommendation</p>
      <Slider label="NVDA weight" value={weights[0]} min={0} max={100} onChange={v => setWeights(w => updateWeight(w, 0, v))} />
      <Slider label="SOXX weight" value={weights[1]} min={0} max={100} onChange={v => setWeights(w => updateWeight(w, 1, v))} />
      <div className="auto-weight"><span>SPY <small>Auto-balancing remainder</small></span><output aria-label="SPY weight">{weights[2]}%</output></div>
      <div className="allocation-strip" aria-hidden="true">{weights.map((weight, i) => <span key={i} style={{ width: `${weight}%`, background: companyColors[['NVDA', 'SOXX', 'SPY'][i]] }} />)}</div>
      <div className="allocation-total" role="status"><span>Total allocation</span><strong data-testid="allocation-total">{weights.reduce((a, b) => a + b, 0)}%</strong></div>
      <p className="small-copy">Last changed weight takes priority; the other adjustable weight may decrease. Default 30/30/40 is illustrative. Estimates assume daily rebalancing, no costs or leverage.</p>
      <div className="portfolio-results glass" aria-live="polite">{[
        ['Annualized historical mean', moments ? percent(moments.annualizedMean) : 'Unavailable'], ['Annualized volatility', moments ? percent(moments.volatility) : 'Unavailable'], ['Historical portfolio Sharpe', ratio(sharpe)],
      ].map(([label, value]) => <p key={label}><span>{label}</span><strong aria-label={label}>{value}</strong></p>)}</div>
      {!analysis && <p className="data-warning">{reason} Your allocation is retained; statistics cannot be inferred from weights alone.</p>}
      {analysis && analysis.riskFree.status === 'unavailable' && <p className="data-warning">Sharpe and CAPM alpha unavailable: {analysis.riskFree.reason}</p>}
      {analysis?.prices.purpose === 'illustrative_fixture' && <p className="preview-badge">Illustrative Data — Numerical Test Fixture</p>}
      {analysis && equal && <p className="small-copy">Equal-weight historical mean {percent(equal.annualizedMean)}, volatility {percent(equal.volatility)}, Sharpe {ratio(equalSharpe)}. SPY historical mean {percent(annualizedMeanReturn(analysis.columns[2]))}, volatility {percent(analysis.statistics[2].volatility)}, Sharpe {ratio(analysis.statistics[2].sharpe)}. These are sample estimates, not forecasts.</p>}
    </section>
    <section className="frontier-panel"><p className="eyebrow">Efficient frontier</p><h2>The risk–return trade-off</h2>
      {analysis && moments ? <><p className="small-copy">Horizontal axis: annualized volatility; vertical axis: annualized historical arithmetic mean. Exact three-asset long-only optimizer; the line displays target-return samples. Red: current allocation. Blue: finite maximum-Sharpe solution, if defined.</p>
        <div className="chart-canvas" aria-hidden="true"><ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 500, height: 250 }}><ScatterChart margin={{ top: 12, right: 20, left: -10, bottom: 20 }} accessibilityLayer={false}>
          <CartesianGrid stroke="#d8d1c5" strokeDasharray="2 3" /><XAxis type="number" dataKey="risk" name="Volatility" unit="%" tick={{ fontSize: 12 }} /><YAxis type="number" dataKey="mean" name="Historical mean" unit="%" tick={{ fontSize: 12 }} />
          <Tooltip cursor={{ strokeDasharray: '3 3' }} formatter={(value, name) => [typeof value === 'number' ? `${value.toFixed(3)}%` : 'Unavailable', name]} />
          <Scatter name="Efficient frontier" data={analysis.frontier.map(plot)} fill="#575B5D" line isAnimationActive={false} />
          <Scatter name="Current portfolio" data={[plot(moments)]} fill="#B3262D" isAnimationActive={false} />
          {analysis.maximumSharpe.status === 'ready' && <Scatter name="Maximum Sharpe" data={[plot(analysis.maximumSharpe.portfolio)]} fill="#7791AD" isAnimationActive={false} />}
        </ScatterChart></ResponsiveContainer></div>
        <p className="small-copy" aria-label="Current portfolio risk and return">Current: mean {percent(moments.annualizedMean)} · volatility {percent(moments.volatility)} · Sharpe {ratio(sharpe)}.</p>
        <p className="small-copy">{analysis.maximumSharpe.status === 'ready' ? `Maximum historical Sharpe: ${ratio(analysis.maximumSharpe.sharpe)}; weights ${analysis.maximumSharpe.portfolio.weights.map(w => percent(w)).join(' / ')} (NVDA / SOXX / SPY). An in-sample optimum is not an investment recommendation.` : `Maximum Sharpe unavailable: ${analysis.maximumSharpe.reason}`}</p>
        <details className="chart-data"><summary>View efficient portfolios as a table</summary><div className="table-scroll"><table><caption>Long-only efficient frontier · historical estimates</caption><thead><tr><th scope="col">Mean</th><th scope="col">Volatility</th><th scope="col">NVDA / SOXX / SPY</th></tr></thead><tbody>{analysis.frontier.map((p, i) => <tr key={i}><td>{percent(p.annualizedMean)}</td><td>{percent(p.volatility)}</td><td>{p.weights.map(w => percent(w)).join(' / ')}</td></tr>)}</tbody></table></div></details>
      </> : <div className="frontier-placeholder"><EmptyState title="Authorized data required">Optimization is implemented and tested. A frontier, current-portfolio point and maximum-Sharpe estimate remain unavailable until authorized prices are connected.</EmptyState></div>}
    </section>
  </>
}
