import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { OutlookProjection } from '../lib/outlook'

export function OutlookChart({ projection }: { projection: OutlookProjection }) {
  const rows = projection.quarters.map(q => ({ ...q, revenue: q.revenue / 1e9, fcf: q.fcf / 1e9, presentValue: q.presentValue / 1e9 }))
  return <section className="scenario-visual" aria-label="Calculated four-quarter scenario">
    <div className="chart-heading"><div><h2>Revenue & free cash flow</h2><p>Calculated scenario · USD billions</p></div><span className="assumption-badge">Assumptions applied</span></div>
    <p className="axis-caption">Q+1–Q+4 after the baseline end · equal quarter steps · not reported results</p>
    <div className="chart-legend"><span><span className="swatch" style={{ background: 'var(--red)' }} />Revenue</span><span><span className="swatch" style={{ background: 'var(--blue)' }} />FCF</span><span>Dashed: discounted FCF</span></div>
    <div className="chart-canvas" aria-hidden="true"><ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 500, height: 250 }}><ComposedChart data={rows} margin={{ top: 15, right: 12, left: -12, bottom: 2 }} accessibilityLayer={false}>
      <CartesianGrid stroke="#d8d1c5" vertical={false} strokeDasharray="2 3" />
      <XAxis dataKey="label" tickLine={false} tick={{ fill: '#626059', fontSize: 12 }} />
      <YAxis width={50} tickLine={false} axisLine={false} tick={{ fill: '#626059', fontSize: 12 }} />
      <Tooltip contentStyle={{ background: '#f9f5ec', border: '1px solid #aaa397', borderRadius: 0, maxWidth: 260, whiteSpace: 'normal' }} labelFormatter={value => `${value}: modeled quarter-end cash flow; Rq = TTM/4 × (1+gq)^q; PVq = FCFq/(1+rq)^q`} formatter={(value, name) => [typeof value === 'number' ? `$${value.toFixed(2)}bn` : 'Unavailable', name]} />
      <Line dataKey="revenue" name="Modeled revenue" stroke="#B3262D" strokeWidth={2.8} dot={false} isAnimationActive={false} />
      <Line dataKey="fcf" name="Modeled FCF" stroke="#7791AD" strokeWidth={2.3} dot={false} isAnimationActive={false} />
      <Line dataKey="presentValue" name="Discounted FCF" stroke="#252525" strokeDasharray="5 3" dot={false} isAnimationActive={false} />
    </ComposedChart></ResponsiveContainer></div>
    <details className="chart-data"><summary>View projected quarters and discount factors</summary><div className="table-scroll"><table><caption>Calculated scenario · raw USD · four quarter-end cash flows</caption><thead><tr><th scope="col">Modeled quarter</th><th scope="col">Revenue</th><th scope="col">FCF</th><th scope="col">Discount divisor</th><th scope="col">Discounted FCF</th></tr></thead><tbody>{projection.quarters.map(q => <tr key={q.quarter}><th scope="row">{q.label}</th><td>{q.revenue.toLocaleString('en-US', { maximumFractionDigits: 0 })}</td><td>{q.fcf.toLocaleString('en-US', { maximumFractionDigits: 0 })}</td><td>{q.discountFactor.toFixed(6)}</td><td>{q.presentValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}</td></tr>)}</tbody></table></div></details>
  </section>
}
