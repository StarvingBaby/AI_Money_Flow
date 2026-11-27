import { useId } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { companyColors, previewRows } from '../fixtures/preview'
import { EmptyState, PreviewBadge } from './Controls'

export function PreviewChart({ title, subtitle, series, count = 12, area = false, show = true }: {
  title: string; subtitle: string; series: string[]; count?: number; area?: boolean; show?: boolean
}) {
  const id = useId()
  const rows = previewRows.slice(-count)
  return <section className="chart-panel" aria-labelledby={id}>
    <div className="chart-heading"><div><h2 id={id}>{title}</h2><p>{subtitle}</p></div><PreviewBadge /></div>
    <p className="axis-caption">Arbitrary preview units · fictional periods</p>
    {show && series.length > 0 ? <>
      <div className="chart-canvas" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 500, height: 250 }}>
          <ComposedChart data={rows} margin={{ top: 15, right: 12, left: -20, bottom: 2 }} accessibilityLayer={false}>
            <CartesianGrid stroke="#d8d1c5" vertical={false} strokeDasharray="2 3" />
            <XAxis dataKey="period" tickLine={false} axisLine={{ stroke: '#aca597' }} tick={{ fill: '#626059', fontSize: 12 }} minTickGap={20} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: '#626059', fontSize: 12 }} />
            <Tooltip contentStyle={{ background: '#f9f5ec', border: '1px solid #aaa397', borderRadius: 0 }} labelFormatter={label => `Fictional period ${label}`} formatter={(value, name) => [`${value} preview units`, name]} />
            {series.map((name, i) => area
              ? <Area key={name} dataKey={name} stackId="preview" stroke={companyColors[name]} fill={companyColors[name]} fillOpacity={0.7} isAnimationActive={false} />
              : <Line key={name} dataKey={name} stroke={companyColors[name]} strokeWidth={name === 'NVDA' || name === 'NVIDIA' ? 2.8 : 2} strokeDasharray={i === 1 ? '6 3' : i === 2 ? '2 3' : undefined} dot={false} isAnimationActive={false} />)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="chart-data"><summary>View illustrative values as a table</summary><div className="table-scroll"><table><caption>{title}: synthetic fixtures, not financial data</caption><thead><tr><th scope="col">Fictional period</th>{series.map(s => <th key={s} scope="col">{s}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.period}><th scope="row">{row.period}</th>{series.map(s => <td key={s}>{row[s as keyof typeof row]}</td>)}</tr>)}</tbody></table></div></details>
    </> : <EmptyState title={series.length === 0 ? 'No series selected' : 'Verified data is not connected'}>{series.length === 0 ? 'Select a company above to restore the preview.' : 'The research chart will appear after source validation. Preview fixtures remain separate from financial datasets.'}</EmptyState>}
  </section>
}
