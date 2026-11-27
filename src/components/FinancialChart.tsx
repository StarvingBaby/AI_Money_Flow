import { useId } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from './Controls'
import { prepareStack, type ChartRow } from '../lib/chartData'

export type { ChartRow } from '../lib/chartData'
export interface ChartSeries { key: string; label: string; color: string }

export function FinancialChart({ title, subtitle, rows, series, unit, area = false }: {
  title: string; subtitle: string; rows: ChartRow[]; series: ChartSeries[]; unit: '$bn' | '%' | 'x'; area?: boolean
}) {
  const id = useId()
  const available = series.length > 0 && rows.some(row => series.some(s => typeof row[s.key] === 'number'))
  const stack = prepareStack(rows, series.map(s => s.key))
  return <section className="chart-panel" aria-labelledby={id}>
    <div className="chart-heading"><div><h2 id={id}>{title}</h2><p>{subtitle}</p></div><span className="financial-badge">Source-verified · {unit}</span></div>
    <p className="axis-caption">Quarter end dates · {unit === '$bn' ? 'USD billions' : unit === '%' ? 'Calculated percentage' : 'Calculated coverage multiple'}</p>
    {available && <p className="axis-caption">Available window: {rows.find(row => series.some(s => typeof row[s.key] === 'number'))?.date} – {rows.filter(row => series.some(s => typeof row[s.key] === 'number')).at(-1)?.date}</p>}
    {!area && series.length > 1 && <div className="chart-legend">{series.map(s => <span key={s.key}><span className="swatch" style={{ background: s.color }} />{s.label}</span>)}</div>}
    {area && stack.incomplete.length > 0 && <p className="small-copy" role="note">Incomplete cohort periods — combined stack withheld: {stack.incomplete.map(row => `${row.date} (missing ${row.missing.join(', ')})`).join('; ')}. Individual reported values remain in the table below.</p>}
    {available ? <><div className="chart-canvas" aria-hidden="true"><ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 500, height: 250 }}><ComposedChart data={area ? stack.rows : rows} margin={{ top: 15, right: 12, left: -18, bottom: 2 }} accessibilityLayer={false}>
      <CartesianGrid stroke="#d8d1c5" vertical={false} strokeDasharray="2 3" />
      <XAxis dataKey="date" tickLine={false} tick={{ fill: '#626059', fontSize: 12 }} padding={{ left: 20, right: 24 }} interval="preserveStartEnd" minTickGap={32} tickFormatter={date => String(date).slice(0, 7)} />
      <YAxis tickLine={false} axisLine={false} tick={{ fill: '#626059', fontSize: 12 }} width={50} />
      <Tooltip contentStyle={{ background: '#f9f5ec', border: '1px solid #aaa397', borderRadius: 0 }} labelFormatter={value => `Quarter ended ${value}`} formatter={(value, name) => [typeof value === 'number' ? `${value.toFixed(2)} ${unit}` : 'N/A', name]} />
      {series.map((s, i) => area
        ? <Area key={s.key} dataKey={s.key} name={s.label} stackId="capex" stroke={s.color} fill={s.color} fillOpacity={0.7} connectNulls={false} isAnimationActive={false} />
        : <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={i === 0 ? 2.8 : 2} strokeDasharray={i === 1 ? '6 3' : i === 2 ? '2 3' : undefined} dot={false} connectNulls={false} isAnimationActive={false} />)}
    </ComposedChart></ResponsiveContainer></div>
      <details className="chart-data"><summary>View chart values as a table</summary><div className="table-scroll"><table><caption>{title} · {unit} · N/A denotes a verified data gap</caption><thead><tr><th scope="col">Quarter end</th>{series.map(s => <th key={s.key} scope="col">{s.label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.date}><th scope="row">{row.date}</th>{series.map(s => <td key={s.key}>{typeof row[s.key] === 'number' ? `${(row[s.key] as number).toFixed(2)} ${unit}` : 'N/A'}</td>)}</tr>)}</tbody></table></div></details>
    </> : <EmptyState title={series.length ? 'No verified values in this window' : 'No series selected'}>{series.length ? 'Missing observations remain unavailable. See source evidence and data-quality notes below.' : 'Select a company to restore the chart.'}</EmptyState>}
  </section>
}
