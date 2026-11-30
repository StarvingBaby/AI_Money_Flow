import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { MarketAnalysis } from '../lib/riskData'
import { wealthIndex } from '../lib/quant'
import { companyColors } from '../lib/companyColors'
import { EmptyState } from './Controls'

export function RiskHistoryChart({ analysis, visible }: { analysis: MarketAnalysis; visible: string[] }) {
  const wealth = analysis.columns.map(column => wealthIndex(column))
  const rows = analysis.priceDates.map((date, i) => ({ date, ...Object.fromEntries(analysis.prices.tickers.map((ticker, j) => [ticker, wealth[j][i]])) }))
  return <section className="chart-panel"><h2>Three exposures. Different paths.</h2><p className="axis-caption">Compounded adjusted total-return proxy · initial wealth 100 at prior close</p>
    {analysis.prices.purpose === 'illustrative_fixture' && <p className="preview-badge">Illustrative Data — Numerical Test Fixture</p>}
    {!visible.length ? <EmptyState title="No series selected">Select an asset to restore its wealth series.</EmptyState> : <><div className="chart-canvas" aria-hidden="true"><ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 500, height: 250 }}><LineChart data={rows} accessibilityLayer={false} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}><CartesianGrid stroke="#d8d1c5" strokeDasharray="2 3" /><XAxis dataKey="date" tickFormatter={date => String(date).slice(0, 7)} minTickGap={40} tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip formatter={(value, name) => [typeof value === 'number' ? value.toFixed(3) : 'Unavailable', name]} />{visible.map((ticker, i) => <Line key={ticker} dataKey={ticker} stroke={companyColors[ticker]} strokeDasharray={i ? '5 3' : undefined} dot={false} isAnimationActive={false} />)}</LineChart></ResponsiveContainer></div><details className="chart-data"><summary>View wealth index values</summary><div className="table-scroll"><table><caption>Adjusted wealth index · starts at 100 at {analysis.priceDates[0]}</caption><thead><tr><th scope="col">Date</th>{visible.map(t => <th scope="col" key={t}>{t}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={row.date}><th scope="row">{row.date}</th>{visible.map(t => <td key={t}>{wealth[analysis.prices.tickers.indexOf(t as typeof analysis.prices.tickers[number])][i].toFixed(3)}</td>)}</tr>)}</tbody></table></div></details></>}
  </section>
}
