import type { FinancialDataset, FinancialMetric, FinancialRecord } from '../types/financials'
import type { Scenario } from './uiState'

const DAY = 86400000
const fields = ['revenue', 'operating_cash_flow', 'cash_capex', 'free_cash_flow'] as const
export const scenarioBounds = { growth: { min: -50, max: 100 }, margin: { min: -20, max: 80 }, discount: { min: 0, max: 30 } } as const
export interface OutlookBaseline {
  start: string; end: string; latestConsolidatedEnd: string
  revenue: number; operatingCashFlow: number; cashCapex: number; freeCashFlow: number; fcfMargin: number
  records: FinancialRecord[]; datasetVersion: string; checkedAt: string; capexNote: string
}
export type BaselineResult = { status: 'ready'; baseline: OutlookBaseline } | { status: 'unavailable'; reason: string }
const day = (value: string | null) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value ? Date.parse(value) : NaN

// Latest *complete* window, never four unrelated non-null quarters. A fallback
// window is surfaced explicitly via latestConsolidatedEnd rather than hidden.
export function buildOutlookBaseline(data: FinancialDataset): BaselineResult {
  const records = data.records.filter(r => r.issuer === 'NVDA' && fields.includes(r.metric as typeof fields[number]))
  const keys = records.map(r => `${r.period_end}:${r.metric}`)
  if (new Set(keys).size !== keys.length) return { status: 'unavailable', reason: 'Duplicate NVIDIA consolidated quarter records require review.' }
  const ends = [...new Set(records.map(r => r.period_end))].sort()
  for (let last = ends.length - 1; last >= 3; last--) {
    const window = ends.slice(last - 3, last + 1)
    const selected: FinancialRecord[] = []
    let previousEnd = NaN, previousSequence = NaN, valid = true
    for (const end of window) {
      const rows = records.filter(r => r.period_end === end)
      const ref = rows.find(r => r.metric === 'revenue')
      if (!ref || rows.length !== 4 || !Number.isFinite(day(ref.period_start)) || !Number.isFinite(day(end)) || end > data.as_of) { valid = false; break }
      const sequence = ref.fiscal_year * 4 + Number(ref.fiscal_quarter.slice(1))
      const duration = (day(end) - day(ref.period_start)) / DAY + 1
      if (!Number.isInteger(ref.fiscal_year) || !/^Q[1-4]$/.test(ref.fiscal_quarter) || duration < 70 || duration > 110 || (selected.length && (day(ref.period_start) !== previousEnd + DAY || sequence !== previousSequence + 1))) { valid = false; break }
      if (rows.some(r => r.value === null || !Number.isSafeInteger(r.value) || r.currency !== 'USD' || r.scale !== 'raw_usd' || r.period_type !== 'quarter' || r.period_start !== ref.period_start || r.fiscal_year !== ref.fiscal_year || r.fiscal_quarter !== ref.fiscal_quarter)) { valid = false; break }
      const amount = (metric: FinancialMetric) => rows.find(r => r.metric === metric)!.value!
      if (amount('revenue') < 0 || amount('cash_capex') < 0 || amount('free_cash_flow') !== amount('operating_cash_flow') - amount('cash_capex')) { valid = false; break }
      selected.push(...rows)
      previousEnd = day(end); previousSequence = sequence
    }
    if (!valid) continue
    const duration = (day(window[3]) - day(selected[0].period_start)) / DAY + 1
    if (duration < 350 || duration > 385) continue
    const sum = (metric: FinancialMetric) => selected.filter(r => r.metric === metric).reduce((total, r) => total + r.value!, 0)
    const revenue = sum('revenue'), operatingCashFlow = sum('operating_cash_flow'), cashCapex = sum('cash_capex'), freeCashFlow = sum('free_cash_flow')
    if (![revenue, operatingCashFlow, cashCapex, freeCashFlow].every(Number.isSafeInteger) || revenue <= 0 || freeCashFlow !== operatingCashFlow - cashCapex) continue
    return { status: 'ready', baseline: { start: selected[0].period_start!, end: window[3], latestConsolidatedEnd: ends.at(-1)!, revenue, operatingCashFlow, cashCapex, freeCashFlow, fcfMargin: freeCashFlow / revenue, records: selected, datasetVersion: data.dataset_version, checkedAt: data.last_successful_update, capexNote: data.coverage.NVDA.capex_note } }
  }
  return { status: 'unavailable', reason: 'No complete four-quarter NVIDIA baseline: revenue, OCF, cash CapEx and FCF must be valid and consecutive. Missing values are not zero-filled.' }
}

// Rates are effective annual decimals here; scenario inputs below are percentages.
export function effectiveQuarterlyRate(annualRate: number): number {
  if (!Number.isFinite(annualRate) || annualRate <= -1) throw new RangeError('Effective annual rate must be finite and greater than -100%.')
  return Math.expm1(Math.log1p(annualRate) / 4)
}
export interface ProjectedQuarter { quarter: number; label: string; revenue: number; fcf: number; discountFactor: number; presentValue: number }
export interface OutlookProjection {
  status: 'ready'; quarters: ProjectedQuarter[]; revenue: number; fcf: number; presentValue: number
  quarterlyGrowthRate: number; quarterlyDiscountRate: number; growthVsTTM: number
}
export type ProjectionResult = OutlookProjection | { status: 'unavailable'; reason: string }

export function projectOutlook(ttmRevenue: number, assumptions: Scenario): ProjectionResult {
  if (!Number.isFinite(ttmRevenue) || ttmRevenue <= 0 || ttmRevenue > Number.MAX_SAFE_INTEGER || !assumptions || (Object.keys(scenarioBounds) as (keyof Scenario)[]).some(key => !Number.isFinite(assumptions[key]) || assumptions[key] < scenarioBounds[key].min || assumptions[key] > scenarioBounds[key].max)) return { status: 'unavailable', reason: 'Enter finite assumptions within the stated bounds and use a positive verified TTM revenue baseline.' }
  const quarterlyGrowthRate = effectiveQuarterlyRate(assumptions.growth / 100)
  const quarterlyDiscountRate = effectiveQuarterlyRate(assumptions.discount / 100)
  const quarters = Array.from({ length: 4 }, (_, index) => {
    const quarter = index + 1
    const revenue = ttmRevenue / 4 * (1 + quarterlyGrowthRate) ** quarter
    const fcf = revenue * assumptions.margin / 100
    const discountFactor = (1 + quarterlyDiscountRate) ** quarter
    return { quarter, label: `Q+${quarter}`, revenue, fcf, discountFactor, presentValue: fcf / discountFactor }
  })
  const revenue = quarters.reduce((total, q) => total + q.revenue, 0)
  const fcf = quarters.reduce((total, q) => total + q.fcf, 0)
  const presentValue = quarters.reduce((total, q) => total + q.presentValue, 0)
  if (![revenue, fcf, presentValue, ...quarters.flatMap(q => [q.revenue, q.fcf, q.presentValue])].every(Number.isFinite)) return { status: 'unavailable', reason: 'The scenario exceeds safe numerical limits.' }
  return { status: 'ready', quarters, revenue, fcf, presentValue, quarterlyGrowthRate, quarterlyDiscountRate, growthVsTTM: revenue / ttmRevenue - 1 }
}

// One-at-a-time local sensitivity; all other assumptions held fixed. Clipped
// neighbors at UI bounds are labeled by their actual parameter values.
export function outlookSensitivity(ttmRevenue: number, values: Scenario) {
  if (projectOutlook(ttmRevenue, values).status !== 'ready') return []
  return (['growth', 'margin', 'discount'] as const).map(key => ({
    key, cases: [-5, 0, 5].map(delta => {
      const value = Math.max(scenarioBounds[key].min, Math.min(scenarioBounds[key].max, values[key] + delta))
      return { value, result: projectOutlook(ttmRevenue, { ...values, [key]: value }) }
    }),
  }))
}
