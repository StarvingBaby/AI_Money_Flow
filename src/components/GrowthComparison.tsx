import { useId } from 'react'
import type { FinancialDataset, Issuer } from '../types/financials'
import { comparisonYoY, growthComparison, growthModes, indexedGrowth, issuerNames, type GrowthMode } from '../lib/research'
import { EmptyState, Note } from './Controls'
import { FinancialChart, type ChartRow } from './FinancialChart'

export function GrowthComparison({ data, selected, count, mode, onChange }: { data: FinancialDataset; selected: Issuer[]; count: number; mode: GrowthMode; onChange: (mode: GrowthMode) => void }) {
  const id = useId(), comparison = growthComparison(data, selected, count)
  const { baseline, latest, points } = comparison
  const rows: ChartRow[] = points.map(point => {
    let cohort = point.comparable ? point.cohort!.value : null, dc = point.comparable ? point.dc!.value : null
    if (mode === 'Indexed Growth (Base = 100)') {
      cohort = baseline && point.date >= baseline.date ? indexedGrowth(cohort, baseline.cohort!.value) : null
      dc = baseline && point.date >= baseline.date ? indexedGrowth(dc, baseline.dc!.value) : null
    } else if (mode === 'YoY Growth (%)') ({ cohort, dc } = comparisonYoY(data, point, selected))
    else { cohort = cohort === null ? null : cohort / 1e9; dc = dc === null ? null : dc / 1e9 }
    return { date: point.date, cohort, dc }
  })
  const periods = Object.fromEntries(points.map(p => [p.date, `CapEx ${p.cohort?.start ?? 'unavailable'}–${p.cohort?.end ?? 'unavailable'}; Data Center ${p.dc?.period_start ?? 'unavailable'}–${p.dc?.period_end ?? 'unavailable'}`]))
  return <section className="growth-comparison" aria-label="Indexed growth comparison">
    <span className="control-label">Comparison instrument</span>
    <div className="segments comparison-modes glass" role="group" aria-label="Growth comparison view" aria-describedby={id}>{growthModes.map(value => <button type="button" key={value} aria-pressed={mode === value} disabled={!comparison.availability[value]} onClick={() => onChange(value)}>{value}</button>)}</div>
    <p className="small-copy" id={id}>Absolute values compare distinct spending and revenue measures. Indexing shows relative change, not equal economic value. Unavailable modes are disabled: indexing needs a positive joint baseline plus a later pair; YoY needs compatible prior-year observations for both series.</p>
    <p className="selection-status" role="status">{selected.length} of 3 tracked funding companies selected: {selected.map(i => issuerNames[i]).join(', ') || 'none'}. {comparison.commonCount} comparable period pairs in the requested window.</p>
    {baseline && latest && <p className="baseline-disclosure" data-testid="growth-baseline">Earliest joint positive baseline: CapEx {baseline.cohort!.start}–{baseline.cohort!.end} (${(baseline.cohort!.value / 1e9).toFixed(3)}bn); Data Center {baseline.dc!.period_start}–{baseline.dc!.period_end} (${(baseline.dc!.value! / 1e9).toFixed(3)}bn). Latest pair: CapEx {latest.cohort?.end}; Data Center {latest.dc?.period_end}. Each index uses its own baseline amount = 100.</p>}
    {mode === 'Indexed Growth (Base = 100)' && baseline && points.some(p => p.date < baseline.date) && <p className="small-copy">Pairs earlier than {baseline.date} are not indexed: the joint positive baseline had not yet been established.</p>}
    <p className="data-warning">Timing convention: NVIDIA is paired to the immediately preceding calendar quarter-end, 0–35 days earlier, with at least half of the shorter reporting interval overlapping. These are approximate comparisons, not identical financial periods. No interpolation, payment attribution or causal inference.</p>
    {comparison.newerUnpaired.length > 0 && <p className="data-warning">Newer unpaired calendar anchors ({comparison.newerUnpaired.join(', ')}) are excluded from the joint chart. The latest comparable pair is older than some available observations; independent observations remain in the financial evidence.</p>}
    {!comparison.availability[mode] ? <EmptyState title="Comparable growth unavailable">{comparison.reason} No usable {mode.toLowerCase()} comparison exists in this selection.</EmptyState> : <>
      {points.some(p => !p.comparable) && <p className="data-warning">Incomplete or incompatible pairs — both plotted values withheld: {points.filter(p => !p.comparable).map(p => p.date).join(', ')}. A partial cohort is never shown as a complete total.</p>}
      {mode === 'YoY Growth (%)' && rows.some(r => r.cohort === null || r.dc === null) && <p className="small-copy">YoY gaps remain unavailable where the corresponding prior-year fiscal quarter, complete cohort or compatible disclosure definition is missing.</p>}
      <FinancialChart title="Investment and supplier growth" subtitle={`${mode} · selected-company cash CapEx / NVIDIA Data Center revenue`} rows={rows}
        series={[{ key:'cohort',label:`Selected-company CapEx (${selected.length} companies)`,color:'#7791AD' },{ key:'dc',label:'NVIDIA Data Center revenue',color:'#B3262D' }]}
        unit={mode === 'Absolute Values' ? '$bn' : mode === 'YoY Growth (%)' ? '%' : 'index'} calculated axisCaption="Calendar quarter-end anchors · actual reporting intervals differ (see source-period table)" columnLabel="Calendar anchor" periodLabel="Calendar anchor" periodDescriptions={periods} />
    </>}
    {points.length > 0 && <Note title="Inspect calendar alignment & source periods"><div className="table-scroll" tabIndex={0} role="region" aria-label="Reporting-period alignment table; scroll horizontally"><table className="alignment-table"><caption>Actual reporting periods behind calendar anchors · no period relabeling</caption><thead><tr><th scope="col">Anchor</th><th scope="col">Selected-company CapEx</th><th scope="col">Data Center revenue</th><th scope="col">Pair status</th></tr></thead><tbody>{points.map(p => <tr key={p.date}><th scope="row">{p.date}</th><td>{p.cohort ? `${p.cohort.start}–${p.cohort.end}` : 'Incomplete or unmatched cohort'}</td><td>{p.dc ? `${p.dc.period_start}–${p.dc.period_end}` : 'Missing, ambiguous or incompatible disclosure'}</td><td>{p.comparable ? 'Comparable under stated lag rule' : 'Withheld'}</td></tr>)}</tbody></table></div></Note>}
  </section>
}
