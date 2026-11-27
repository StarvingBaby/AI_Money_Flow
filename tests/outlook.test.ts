import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildOutlookBaseline, effectiveQuarterlyRate, outlookSensitivity, projectOutlook, scenarioBounds } from '../src/lib/outlook'
import { parseFinancialDataset } from '../src/lib/financialData'
import { presets } from '../src/lib/uiState'
import type { FinancialDataset } from '../src/types/financials'

const snapshot = parseFinancialDataset(JSON.parse(readFileSync('public/data/financials.json', 'utf8')))
const reference: { cases: { name: string; ttm_revenue: number; assumptions: { growth: number; margin: number; discount: number }; revenue: string; fcf: string; presentValue: string; quarters: { revenue: string; fcf: string; presentValue: string }[] }[] } = JSON.parse(readFileSync('tests/fixtures/outlook_reference.json', 'utf8'))

// Accounting-only synthetic quarters. No fixture is exported as an observation.
function fixture(): FinancialDataset {
  const template = snapshot.records.find(r => r.issuer === 'NVDA' && r.metric === 'revenue')!
  return { ...snapshot, as_of: '2025-02-01', records: [
    ['2024-01-01', '2024-03-31'], ['2024-04-01', '2024-06-30'], ['2024-07-01', '2024-09-30'], ['2024-10-01', '2024-12-31'],
  ].flatMap(([start, end], i) => (['revenue', 'operating_cash_flow', 'cash_capex', 'free_cash_flow'] as const).map(metric => ({ ...template, record_id: `test:${metric}:${end}`, metric, period_start: start, period_end: end, fiscal_year: 2024, fiscal_quarter: `Q${i + 1}`, value: { revenue: 100, operating_cash_flow: 40, cash_capex: 10, free_cash_flow: 30 }[metric] }))) }
}

describe('verified four-quarter baseline', () => {
  it('sums matching quarters and derives the historical margin with original lineage intact', () => {
    const data = fixture(), result = buildOutlookBaseline(data)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') throw new Error('baseline unavailable')
    expect(result.baseline).toMatchObject({ start: '2024-01-01', end: '2024-12-31', revenue: 400, operatingCashFlow: 160, cashCapex: 40, freeCashFlow: 120, fcfMargin: 0.3 })
    expect(result.baseline.records[0]).toBe(data.records[0])
    expect(result.baseline.datasetVersion).toBe(data.dataset_version)
  })
  it('uses actual NVIDIA dates across fiscal years and excludes newer Data Center disclosures', () => {
    // Pin a historical reconciliation window, not whichever quarter a future
    // automated refresh adds. Keep newer Data Center records to test exclusion.
    const result = buildOutlookBaseline({ ...snapshot, records: snapshot.records.filter(r => r.period_end <= '2026-07-26' || r.metric === 'data_center_revenue') })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') throw new Error('baseline unavailable')
    const b = result.baseline
    expect(b.start).toBe('2025-07-28')
    expect(b.end).toBe('2026-07-26')
    // Independent sum of the four pinned normalized quarterly records.
    expect(b.revenue).toBe(57_006e6 + 68_127e6 + 81_615e6 + 96_221e6)
    expect(b.operatingCashFlow).toBe(23_751e6 + 36_188e6 + 50_344e6 + 24_077e6)
    expect(b.cashCapex).toBe(1_636e6 + 1_284e6 + 1_757e6 + 2_677e6)
    expect(b.freeCashFlow).toBe(b.operatingCashFlow - b.cashCapex)
    expect(b.fcfMargin).toBeCloseTo(127006 / 302969, 12)
    expect(b.records).toHaveLength(16)
    expect(b.records.every(r => r.metric !== 'data_center_revenue')).toBe(true)
  })
  it('rejects missing, nonconsecutive, duplicated, mislabeled or inconsistent quarters', () => {
    for (const mutate of [
      (d: FinancialDataset) => { d.records[0].value = null },
      (d: FinancialDataset) => { d.records.splice(4, 4) },
      (d: FinancialDataset) => { d.records.push(d.records[0]) },
      (d: FinancialDataset) => { d.records[4].period_start = '2024-04-02' },
      (d: FinancialDataset) => { d.records[4].fiscal_quarter = 'Q3' },
      (d: FinancialDataset) => { d.records[3].value = 999 },
      (d: FinancialDataset) => { d.records[0].value = NaN },
      (d: FinancialDataset) => { d.records[0].currency = 'EUR' as 'USD' },
      (d: FinancialDataset) => { d.records.filter(r => r.metric === 'revenue').forEach(r => { r.value = 0 }) },
    ]) {
      const data = fixture(); mutate(data)
      expect(buildOutlookBaseline(data).status).toBe('unavailable')
    }
  })
  it('selects an older complete window explicitly if newer quarters are incomplete', () => {
    const data = structuredClone(snapshot)
    const latest = data.coverage.NVDA.through
    for (const r of data.records) if (r.issuer === 'NVDA' && r.period_end === latest && ['cash_capex', 'free_cash_flow'].includes(r.metric)) r.value = null
    const result = buildOutlookBaseline(data)
    expect(result.status).toBe('ready')
    if (result.status === 'ready') {
      const earlierEnds = [...new Set(data.records.filter(r => r.issuer === 'NVDA' && r.metric === 'revenue' && r.period_end < latest).map(r => r.period_end))].sort()
      expect(result.baseline.end).toBe(earlierEnds.at(-1))
      expect(result.baseline.latestConsolidatedEnd).toBe(latest)
    }
  })
  it('retains negative historical FCF instead of erasing it', () => {
    const data = fixture()
    for (const r of data.records) if (r.metric === 'operating_cash_flow') r.value = -10; else if (r.metric === 'free_cash_flow') r.value = -20
    const result = buildOutlookBaseline(data)
    expect(result.status === 'ready' && result.baseline.fcfMargin).toBe(-0.2)
  })
})

describe('quarterly compounding and cash-flow NPV', () => {
  it('matches independently generated 45-digit Decimal annual-factor references', () => {
    for (const example of reference.cases) {
      const actual = projectOutlook(example.ttm_revenue, example.assumptions)
      expect(actual.status, example.name).toBe('ready')
      if (actual.status !== 'ready') throw new Error('Model unavailable')
      for (const key of ['revenue', 'fcf', 'presentValue'] as const) {
        expect(actual[key], `${example.name}: ${key}`).toBeCloseTo(Number(example[key]), 10)
        actual.quarters.forEach((quarter, i) => expect(quarter[key]).toBeCloseTo(Number(example.quarters[i][key]), 10))
      }
    }
  })
  it('is finite, deterministic and leaves inputs unchanged throughout a bounded grid', () => {
    for (const growth of [-50, -10, 0, 20, 45, 100]) for (const margin of [-20, 0, 25, 40, 55, 80]) for (const discount of [0, 8, 10, 12, 14, 30]) {
      const inputs = Object.freeze({ growth, margin, discount })
      const first = projectOutlook(302_969e6, inputs)
      expect(first).toEqual(projectOutlook(302_969e6, inputs))
      expect(first.status).toBe('ready')
      if (first.status === 'ready') expect([first.revenue, first.fcf, first.presentValue, first.growthVsTTM, ...first.quarters.flatMap(q => [q.revenue, q.fcf, q.presentValue, q.discountFactor])].every(Number.isFinite)).toBe(true)
    }
  })
  it('converts effective annual interest correctly, including zero and invalid rates', () => {
    expect(effectiveQuarterlyRate(0)).toBe(0)
    expect((1 + effectiveQuarterlyRate(0.12)) ** 4).toBeCloseTo(1.12, 14)
    expect(effectiveQuarterlyRate(0.12)).not.toBe(0.12)
    for (const rate of [NaN, Infinity, -1, -2]) expect(() => effectiveQuarterlyRate(rate)).toThrow()
  })
  it('matches an independently constructed geometric-growth and discounting example', () => {
    // 46.41% effective annual growth -> exactly 10% quarterly growth.
    const model = projectOutlook(400, { growth: 46.41, margin: 50, discount: 12 })
    expect(model.status).toBe('ready')
    if (model.status !== 'ready') throw new Error('model unavailable')
    const revenues = [110, 121, 133.1, 146.41]
    model.quarters.forEach((q, i) => {
      expect(q.revenue).toBeCloseTo(revenues[i], 10)
      expect(q.fcf).toBeCloseTo(revenues[i] / 2, 10)
      // Independent expression in annual rate at fractional-year timing.
      expect(q.presentValue).toBeCloseTo(revenues[i] / 2 / 1.12 ** ((i + 1) / 4), 10)
    })
    expect(model.revenue).toBeCloseTo(510.51, 10)
    expect(model.presentValue).toBeCloseTo(revenues.reduce((total, revenue, i) => total + revenue * 0.5 / 1.12 ** ((i + 1) / 4), 0), 10)
    expect(model.revenue).not.toBeCloseTo(400 * 1.4641)
    expect(model.quarters[0].discountFactor).toBeGreaterThan(1)
  })
  it('supports zero growth, zero discount, zero margin and negative cash flows', () => {
    const flat = projectOutlook(400, { growth: 0, margin: 25, discount: 0 })
    expect(flat).toMatchObject({ status: 'ready', revenue: 400, fcf: 100, presentValue: 100 })
    expect(projectOutlook(400, { growth: 20, margin: 0, discount: 12 })).toMatchObject({ fcf: 0, presentValue: 0 })
    const negative = projectOutlook(400, { growth: 0, margin: -20, discount: 12 })
    expect(negative.status === 'ready' && negative.presentValue < 0 && negative.presentValue > negative.fcf).toBe(true)
  })
  it('keeps every preset and every input-bound combination finite', () => {
    for (const preset of Object.values(presets)) expect(projectOutlook(400, preset).status).toBe('ready')
    for (const growth of [-50, 100]) for (const margin of [-20, 80]) for (const discount of [0, 30]) {
      const result = projectOutlook(400, { growth, margin, discount })
      expect(result.status).toBe('ready')
      if (result.status === 'ready') expect([result.revenue, result.fcf, result.presentValue].every(Number.isFinite)).toBe(true)
    }
  })
  it('returns unavailable for invalid baseline or assumptions without NaN/Infinity outputs', () => {
    for (const value of [0, -1, NaN, Infinity, Number.MAX_VALUE]) expect(projectOutlook(value, presets.Base).status).toBe('unavailable')
    for (const key of Object.keys(scenarioBounds) as (keyof typeof scenarioBounds)[]) for (const value of [NaN, Infinity, scenarioBounds[key].min - 1, scenarioBounds[key].max + 1]) {
      expect(projectOutlook(400, { ...presets.Base, [key]: value }).status).toBe('unavailable')
    }
    expect(outlookSensitivity(400, { ...presets.Base, growth: NaN })).toEqual([])
  })
  it('calculates one-at-a-time sensitivity and clips labels to real bounds', () => {
    const sensitivity = outlookSensitivity(400, presets.Base)
    for (const row of sensitivity) {
      const amounts = row.cases.map(c => c.result.status === 'ready' ? c.result.presentValue : NaN)
      if (row.key === 'discount') expect(amounts[0]).toBeGreaterThan(amounts[2]); else expect(amounts[2]).toBeGreaterThan(amounts[0])
      for (const cell of row.cases) expect(cell.result).toEqual(projectOutlook(400, { ...presets.Base, [row.key]: cell.value }))
    }
    expect(outlookSensitivity(400, { ...presets.Base, discount: 0 })[2].cases.map(c => c.value)).toEqual([0, 0, 5])
  })
})
