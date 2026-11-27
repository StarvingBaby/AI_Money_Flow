import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { datasetIsStale, matchedRatio, parseFinancialDataset, sourceInputs } from '../src/lib/financialData'
import { prepareStack } from '../src/lib/chartData'

const raw = JSON.parse(readFileSync('public/data/financials.json', 'utf8'))
const data = parseFinancialDataset(raw)

describe('financial dataset boundary and accounting ratios', () => {
  it('accepts the validated snapshot and traces calculated quarters to original YTD inputs', () => {
    const derived = data.records.find(r => r.metric === 'operating_cash_flow' && r.provenance === 'calculated' && r.value !== null)!
    const inputs = sourceInputs(derived, data)
    expect(inputs).toHaveLength(2)
    expect(inputs[0].value - inputs[1].value).toBe(derived.value)
    expect(inputs[0].period_start).toBe(inputs[1].period_start)
  })
  it('rejects malformed, duplicate and incorrectly scaled records', () => {
    for (const change of [(d: typeof raw) => { d.schema_version = 999 }, (d: typeof raw) => { d.records.push(d.records[0]) }, (d: typeof raw) => { d.records[0].currency = 'EUR' }, (d: typeof raw) => { d.records[0].value = Infinity }]) {
      const invalid = structuredClone(raw)
      change(invalid)
      expect(() => parseFinancialDataset(invalid)).toThrow()
    }
    expect(() => parseFinancialDataset({ ...raw, source_observations: [null] })).toThrow('source records')
  })
  it('uses matched periods and unavailable values for invalid denominators', () => {
    const numerator = data.records.find(r => r.issuer === 'MSFT' && r.metric === 'cash_capex' && r.value !== null)!
    const denominator = data.records.find(r => r.issuer === numerator.issuer && r.metric === 'revenue' && r.period_end === numerator.period_end)!
    expect(matchedRatio(numerator, denominator, 100)).toBeCloseTo(numerator.value! / denominator.value! * 100)
    expect(matchedRatio(numerator, { ...denominator, value: 0 })).toBeNull()
    expect(matchedRatio(numerator, { ...denominator, period_end: '1990-01-01' })).toBeNull()
    expect(matchedRatio(numerator, { ...denominator, issuer: 'META' })).toBeNull()
    expect(matchedRatio({ ...numerator, value: null }, denominator)).toBeNull()
  })
  it('keeps source-check staleness separate from reporting-period dates', () => {
    expect(datasetIsStale('2026-11-26T00:00:00Z', Date.parse('2026-11-27T00:00:00Z'))).toBe(false)
    expect(datasetIsStale('2026-11-26T00:00:00Z', Date.parse('2026-11-30T00:00:00Z'))).toBe(true)
  })
  it('rejects malformed consumed metadata and broken FCF references', () => {
    const mutations = [
      (d: typeof raw) => { d.source_observations[0].source_tag = {} },
      (d: typeof raw) => { d.source_observations[0].accession = [] },
      (d: typeof raw) => { d.source_observations[0].filed_at = '2024-02-30' },
      (d: typeof raw) => { d.records[0].methodology_note = {} },
      (d: typeof raw) => { d.records[0].manual_verified_at = {} },
      (d: typeof raw) => { d.records[0].component_ids = [{}] },
      (d: typeof raw) => { d.coverage.MSFT.capex_note = {} },
      (d: typeof raw) => { d.warnings = [{}] },
      (d: typeof raw) => { const fcf = d.records.find((r: { metric: string }) => r.metric === 'free_cash_flow'); fcf.component_ids = [fcf.record_id, fcf.record_id] },
      (d: typeof raw) => { d.records.find((r: { metric: string; value: number | null }) => r.metric === 'data_center_revenue' && r.value !== null).definition_version = 'incompatible' },
    ]
    for (const mutate of mutations) {
      const invalid = structuredClone(raw)
      mutate(invalid)
      expect(() => parseFinancialDataset(invalid)).toThrow()
    }
  })
  it('withholds incomplete cohort stacks without altering original observations', () => {
    const rows = [{ date: '2025-03-31', MSFT: 4, META: 3 }, { date: '2025-06-30', MSFT: null, META: 5 }]
    const prepared = prepareStack(rows, ['MSFT', 'META'])
    expect(prepared.incomplete).toEqual([{ date: '2025-06-30', missing: ['MSFT'] }])
    expect(prepared.rows).toEqual([rows[0], { date: '2025-06-30', MSFT: null, META: null }])
    expect(rows[1].META).toBe(5)
    expect(prepareStack(rows, ['META']).incomplete).toEqual([])
  })
})
