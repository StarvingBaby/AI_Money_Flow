import type { FinancialDataset, FinancialMetric, FinancialRecord, Issuer } from '../types/financials'

export const hyperscalers: Issuer[] = ['MSFT', 'GOOGL', 'META']
export const issuerNames: Record<Issuer, string> = { MSFT: 'Microsoft', GOOGL: 'Alphabet', META: 'Meta', NVDA: 'NVIDIA' }
export const lenses = ['Investment Intensity', 'Cash Flow Coverage', 'Growth Comparison'] as const
export type ResearchLens = typeof lenses[number]
export const growthModes = ['Absolute Values', 'Indexed Growth (Base = 100)', 'YoY Growth (%)'] as const
export type GrowthMode = typeof growthModes[number]
export type ResearchMetric = 'Cash CapEx' | 'CapEx / Revenue' | 'OCF / CapEx' | 'CapEx YoY' | 'Operating Cash Flow' | 'Free Cash Flow' | 'FCF Margin'
export const lensMetrics: Record<Exclude<ResearchLens, 'Growth Comparison'>, ResearchMetric[]> = {
  'Investment Intensity': ['Cash CapEx', 'CapEx / Revenue', 'OCF / CapEx', 'CapEx YoY'],
  'Cash Flow Coverage': ['OCF / CapEx', 'Operating Cash Flow', 'Cash CapEx', 'Free Cash Flow', 'FCF Margin'],
}
const DAY = 86400000
const date = (s: string | null) => s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s ? Date.parse(s) : NaN
const duration = (r: FinancialRecord) => (date(r.period_end) - date(r.period_start)) / DAY + 1
export function validQuarter(r?: FinancialRecord | null): r is FinancialRecord & { value: number } {
  return !!r && r.value !== null && Number.isSafeInteger(r.value) && Number.isSafeInteger(r.fiscal_year) && /^Q[1-4]$/.test(r.fiscal_quarter) && r.currency === 'USD' && r.scale === 'raw_usd' && r.period_type === 'quarter' && duration(r) >= 70 && duration(r) <= 110
}
function ratio(n: FinancialRecord | undefined, d: FinancialRecord | undefined, numeratorMetric: FinancialMetric, denominatorMetric: FinancialMetric, scale: number) {
  if (!validQuarter(n) || !validQuarter(d) || n.metric !== numeratorMetric || d.metric !== denominatorMetric || d.value <= 0 || n.issuer !== d.issuer || n.period_start !== d.period_start || n.period_end !== d.period_end || n.fiscal_year !== d.fiscal_year || n.fiscal_quarter !== d.fiscal_quarter) return null
  const value = n.value / d.value * scale
  return Number.isFinite(value) ? value : null
}
export const capexIntensity = (capex?: FinancialRecord, revenue?: FinancialRecord) => capex?.value !== null && capex?.value !== undefined && capex.value < 0 ? null : ratio(capex, revenue, 'cash_capex', 'revenue', 100)
export const cashCoverage = (ocf?: FinancialRecord, capex?: FinancialRecord) => ratio(ocf, capex, 'operating_cash_flow', 'cash_capex', 1)
export const fcfMargin = (fcf?: FinancialRecord, revenue?: FinancialRecord) => ratio(fcf, revenue, 'free_cash_flow', 'revenue', 100)
export function yearOverYear(current?: FinancialRecord, prior?: FinancialRecord): number | null {
  if (!validQuarter(current) || !validQuarter(prior) || prior.value <= 0 || current.issuer !== prior.issuer || current.metric !== prior.metric || current.fiscal_year !== prior.fiscal_year + 1 || current.fiscal_quarter !== prior.fiscal_quarter) return null
  if (['cash_capex', 'data_center_revenue'].includes(current.metric) && current.value < 0) return null
  const startGap = (date(current.period_start) - date(prior.period_start)) / DAY
  const endGap = (date(current.period_end) - date(prior.period_end)) / DAY
  if (startGap < 350 || startGap > 385 || endGap < 350 || endGap > 385) return null
  if (current.metric === 'data_center_revenue' ? !current.definition_version?.trim() || current.definition_version !== prior.definition_version : current.source_tag !== prior.source_tag || (current.metric !== 'free_cash_flow' && !current.source_tag?.trim())) return null
  const value = (current.value / prior.value - 1) * 100
  return Number.isFinite(value) ? value : null
}
export function indexedGrowth(value: number | null, baseline: number | null) {
  if (value === null || baseline === null || !Number.isFinite(value) || !Number.isFinite(baseline) || baseline <= 0) return null
  const result = value / baseline * 100
  return Number.isFinite(result) ? result : null
}
export function getRecord(data: FinancialDataset, issuer: Issuer, metric: FinancialMetric, end: string) {
  const matches = data.records.filter(r => r.issuer === issuer && r.metric === metric && r.period_end === end)
  return matches.length === 1 ? matches[0] : undefined
}
export function priorYear(data: FinancialDataset, row?: FinancialRecord) {
  if (!row) return undefined
  const matches = data.records.filter(r => r.issuer === row.issuer && r.metric === row.metric && r.fiscal_year === row.fiscal_year - 1 && r.fiscal_quarter === row.fiscal_quarter)
  return matches.length === 1 ? matches[0] : undefined
}
export function metricValue(data: FinancialDataset, issuer: Issuer, end: string, metric: ResearchMetric): number | null {
  const get = (key: FinancialMetric) => getRecord(data, issuer, key, end)
  if (metric === 'CapEx / Revenue') return capexIntensity(get('cash_capex'), get('revenue'))
  if (metric === 'OCF / CapEx') return cashCoverage(get('operating_cash_flow'), get('cash_capex'))
  if (metric === 'FCF Margin') return fcfMargin(get('free_cash_flow'), get('revenue'))
  if (metric === 'CapEx YoY') return yearOverYear(get('cash_capex'), priorYear(data, get('cash_capex')))
  const row = get(metric === 'Cash CapEx' ? 'cash_capex' : metric === 'Operating Cash Flow' ? 'operating_cash_flow' : 'free_cash_flow')
  return validQuarter(row) && (metric !== 'Cash CapEx' || row.value >= 0) ? row.value / 1e9 : null
}
export function metricUnit(metric: ResearchMetric): '$bn' | '%' | 'x' {
  return metric === 'OCF / CapEx' ? 'x' : ['CapEx / Revenue', 'FCF Margin', 'CapEx YoY'].includes(metric) ? '%' : '$bn'
}
export function selectedEnds(data: FinancialDataset, selected: Issuer[], count: number) {
  return [...new Set([...data.records.filter(r => selected.includes(r.issuer) && r.metric === 'cash_capex').map(r => r.period_end), ...selected.flatMap(i => data.coverage[i]?.through ? [data.coverage[i].through] : [])])].sort().slice(-count)
}

export interface CohortObservation { value: number; start: string; end: string; records: FinancialRecord[] }
export function cohortAt(data: FinancialDataset, selected: Issuer[], end: string): CohortObservation | null {
  if (!selected.length || new Set(selected).size !== selected.length || selected.some(i => !hyperscalers.includes(i))) return null
  const rows = selected.map(i => getRecord(data, i, 'cash_capex', end))
  if (!rows.every(validQuarter) || rows.some(r => r.value < 0 || r.period_start !== rows[0].period_start)) return null
  const total = rows.reduce((sum, r) => sum + r.value, 0)
  return Number.isSafeInteger(total) ? { value: total, start: rows[0].period_start!, end, records: rows } : null
}
// Pair actual NVIDIA dates only to the immediately preceding calendar quarter
// end, at most 35 days earlier. Fiscal-quarter labels never establish a match.
export function comparisonBucket(end: string): string | null {
  const time = date(end)
  if (!Number.isFinite(time)) return null
  const d = new Date(time), year = d.getUTCFullYear(), month = d.getUTCMonth()
  const thisEnd = Date.UTC(year, Math.floor(month / 3) * 3 + 3, 0)
  const anchor = time === thisEnd ? thisEnd : Date.UTC(year, Math.floor(month / 3) * 3, 0)
  return time - anchor <= 35 * DAY ? new Date(anchor).toISOString().slice(0, 10) : null
}
export interface ComparisonPoint { date: string; cohort: CohortObservation | null; dc: FinancialRecord | null; comparable: boolean }
function overlappingPair(cohort: CohortObservation | null, dc?: FinancialRecord | null) {
  if (!cohort || !validQuarter(dc) || comparisonBucket(dc.period_end) !== cohort.end) return false
  const overlap = Math.min(date(cohort.end), date(dc.period_end)) - Math.max(date(cohort.start), date(dc.period_start)) + DAY
  return overlap / DAY >= Math.min((date(cohort.end) - date(cohort.start)) / DAY + 1, duration(dc)) / 2
}
export function comparablePeriods(data: FinancialDataset, selected: Issuer[], count: number) {
  const disclosures = data.records.filter(r => r.issuer === 'NVDA' && r.metric === 'data_center_revenue')
  const definitions = new Set(disclosures.filter(r => r.value !== null).map(r => r.definition_version))
  if (definitions.size !== 1 || ![...definitions][0]?.trim()) return { points: [] as ComparisonPoint[], reason: 'Data Center definitions are unavailable or incompatible; comparison withheld.' }
  const mapped = disclosures.map(r => ({ row: r, anchor: comparisonBucket(r.period_end) }))
  const observed = [...selectedEnds(data, selected, 120), ...mapped.flatMap(p => p.anchor ? [p.anchor] : [])].sort()
  const calendar: string[] = []
  if (selected.length && Number.isInteger(count) && count > 0 && count <= 120 && observed.length) {
    const first = new Date(observed[0]), last = date(observed.at(-1)!)
    for (let q = Math.floor(first.getUTCMonth() / 3); q < Math.floor(first.getUTCMonth() / 3) + 120; q++) {
      const end = new Date(Date.UTC(first.getUTCFullYear(), q * 3 + 3, 0)).toISOString().slice(0, 10)
      if (date(end) > last) break
      calendar.push(end)
    }
  }
  const anchors = calendar.slice(-count)
  const points: ComparisonPoint[] = anchors.map(end => {
    const cohort = cohortAt(data, selected, end)
    const matches = mapped.filter(p => p.anchor === end)
    const candidate = matches.length === 1 ? matches[0].row : null
    const dc = candidate && validQuarter(candidate) && candidate.value >= 0 && candidate.definition_version ? candidate : null
    const comparable = overlappingPair(cohort, dc)
    return { date: end, cohort, dc, comparable }
  })
  return { points, reason: selected.length ? 'A comparison needs complete selected-company cash CapEx and a compatible Data Center quarter ending 0–35 days later, with at least half of the shorter reporting interval overlapping.' : 'Select at least one company; an empty selection is not zero CapEx.' }
}
export function comparisonYoY(data: FinancialDataset, point: ComparisonPoint, selected: Issuer[]) {
  if (!point.comparable || !point.cohort || !point.dc) return { cohort: null, dc: null }
  const previous = point.cohort.records.map(r => priorYear(data, r))
  let cohort: number | null = null
  if (previous.every(validQuarter) && point.cohort.records.every((r, i) => yearOverYear(r, previous[i]) !== null)) {
    const prior = cohortAt(data, selected, previous[0].period_end)
    const previousDC = priorYear(data, point.dc)
    // Keep the annual pair under the same actual-date alignment rule.
    if (prior && prior.value > 0 && previous.every(r => r.period_end === prior.end) && overlappingPair(prior, previousDC)) cohort = (point.cohort.value / prior.value - 1) * 100
  }
  return { cohort: cohort !== null && Number.isFinite(cohort) ? cohort : null, dc: yearOverYear(point.dc, priorYear(data, point.dc)) }
}
export function growthComparison(data: FinancialDataset, selected: Issuer[], count: number) {
  const comparison = comparablePeriods(data, selected, count)
  const common = comparison.points.filter(p => p.comparable)
  const baseline = common.find(p => p.cohort!.value > 0 && p.dc!.value! > 0) ?? null
  const latest = common.at(-1) ?? null
  const enough = common.length >= 2
  const points = enough ? comparison.points.filter(p => p.date >= common[0].date && p.date <= latest!.date) : []
  const indexed = !!(enough && baseline && points.some(p => p.comparable && p.date > baseline.date))
  const yoy = enough && points.some(p => { const y = comparisonYoY(data, p, selected); return y.cohort !== null && y.dc !== null })
  return { ...comparison, points, baseline, latest, newerUnpaired: latest ? comparison.points.filter(p => p.date > latest.date).map(p => p.date) : [], commonCount: common.length, availability: { 'Absolute Values': enough, 'Indexed Growth (Base = 100)': indexed, 'YoY Growth (%)': yoy } }
}
