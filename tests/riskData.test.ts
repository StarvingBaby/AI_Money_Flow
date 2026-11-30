import { describe, expect, it } from 'vitest'
import { alignedPriceReturns, alignRiskFree, buildMarketAnalysis, parseRatesDataset } from '../src/lib/riskData'
import { riskInput, riskTestNow } from './fixtures/riskInput'

describe('session and risk-free alignment', () => {
  it('uses strictly prior nonmissing dates through a weekend, never same-day rates', () => {
    const { rates } = riskInput()
    const monday = rates.observations.find(r => r.observation_date === '2025-03-03')!
    monday.yield_percent = 99; monday.original_value = '99'
    const result = alignRiskFree(['2025-03-03','2025-03-04'], rates, riskTestNow)
    expect(result.status).toBe('ready')
    if (result.status === 'ready') {
      expect(result.sourceDates).toEqual(['2025-02-28','2025-03-03'])
      expect(result.values[0]).toBeCloseTo(1.04 ** (1/252) - 1, 14)
      expect(result.values[1]).toBeCloseTo(1.99 ** (1/252) - 1, 14)
    }
  })
  it('withholds absent, stale, future-dated and malformed rates without a fallback', () => {
    const { rates } = riskInput()
    expect(alignRiskFree(['2025-03-03'], undefined, riskTestNow).status).toBe('unavailable')
    const stale = structuredClone(rates); stale.source.retrieved_at = stale.last_successful_update = '2025-03-01T00:00:00Z'
    expect(alignRiskFree(['2025-03-03'], stale, riskTestNow).status).toBe('unavailable')
    const future = structuredClone(rates); future.source.retrieved_at = future.last_successful_update = '2025-03-09T00:00:00Z'
    expect(alignRiskFree(['2025-03-03'], future, riskTestNow).status).toBe('unavailable')
    // Even an otherwise fresh export cannot contain calendar observations
    // after the analysis clock (source timestamps alone are insufficient).
    const futureCalendar = structuredClone(rates)
    futureCalendar.requested_end = '2025-03-09'
    futureCalendar.observations.push({ ...futureCalendar.observations.at(-1)!, observation_date: '2025-03-09' })
    expect(alignRiskFree(['2025-03-03'], futureCalendar, riskTestNow).status).toBe('unavailable')
    const old = structuredClone(rates)
    old.observations.forEach(r => { if (r.observation_date >= '2025-02-20') { r.yield_percent = null; r.original_value = null; r.status = 'no_observation'; r.missing_reason = 'Unavailable test date' } })
    old.latest_observation_date = '2025-02-19'
    expect(alignRiskFree(['2025-03-03'], old, riskTestNow).status).toBe('unavailable')
    expect(() => parseRatesDataset({ ...rates, source: { ...rates.source, attribution: {} } })).toThrow()
    expect(alignRiskFree(['2025-03-03','2025-03-03'], rates, riskTestNow).status).toBe('unavailable')
  })
  it('never backfills from a future quote when the preceding observation is missing', () => {
    const { rates } = riskInput()
    for (const row of rates.observations) if (row.observation_date < '2025-03-03') { row.yield_percent = null; row.original_value = null; row.status = 'no_observation'; row.missing_reason = 'Missing synthetic history' }
    expect(alignRiskFree(['2025-03-03'], rates, riskTestNow).status).toBe('unavailable')
  })
  it('preserves genuine zero and negative quoted yields in the conversion', () => {
    const { rates } = riskInput()
    const row = rates.observations.find(r => r.observation_date === '2025-02-28')!
    row.yield_percent = 0; row.original_value = '0.00'
    const zero = alignRiskFree(['2025-03-03'], rates, riskTestNow)
    expect(zero.status === 'ready' && zero.values[0]).toBe(0)
    row.yield_percent = -.1; row.original_value = '-0.10'
    const negative = alignRiskFree(['2025-03-03'], rates, riskTestNow)
    expect(negative.status === 'ready' && negative.values[0]).toBeCloseTo(.999 ** (1/252)-1,14)
  })
  it('rejects missing/nonoverlapping equity sessions rather than bridging a gap', () => {
    const { prices } = riskInput()
    const missing = structuredClone(prices)
    missing.observations.find(r => r.ticker === 'SPY' && r.session_date === missing.expected_sessions[10])!.adjusted_close = null
    expect(() => alignedPriceReturns(missing,'Max')).toThrow('no filling')
    const disjoint = structuredClone(prices)
    disjoint.observations = disjoint.observations.filter(r => !(r.ticker === 'NVDA' && r.session_date === disjoint.expected_sessions[1]))
    expect(() => alignedPriceReturns(disjoint,'Max')).toThrow()
  })
  it('uses a valid prior close and refuses insufficient calendar windows', () => {
    const { prices } = riskInput()
    const max = alignedPriceReturns(prices,'Max')
    expect(max.columns.every(c => c.length === max.dates.length)).toBe(true)
    expect(max.priceDates[0]).toBe(prices.expected_sessions[0])
    expect(Date.parse(alignedPriceReturns(prices,'3M').dates[0])).toBeGreaterThanOrEqual(Date.parse('2024-12-07'))
    expect(() => alignedPriceReturns(prices,'1Y')).toThrow('prior close')
    expect(() => alignedPriceReturns({ ...prices, expected_sessions: prices.expected_sessions.slice(-10) },'Max')).toThrow('20 aligned')
  })
})
describe('licensing and analysis boundaries', () => {
  it('keeps all production results unavailable without authorized history', () => {
    expect(buildMarketAnalysis(undefined,undefined,'3Y').status).toBe('unavailable')
    const { prices, rates } = riskInput()
    expect(buildMarketAnalysis(prices,rates,'Max',riskTestNow).status).toBe('unavailable')
  })
  it('supports the isolated full simulator while keeping missing-rate metrics undefined', () => {
    const { prices, rates } = riskInput()
    const valid = buildMarketAnalysis(prices,rates,'Max',riskTestNow,true)
    expect(valid.status).toBe('ready')
    if (valid.status === 'ready') {
      expect(valid.riskFree.status).toBe('ready')
      expect(valid.statistics.every(s => s.sharpe !== null)).toBe(true)
      expect(valid.frontier.length).toBeGreaterThan(0)
      expect(valid.maximumSharpe.status).toBe('ready')
    }
    const absent = buildMarketAnalysis(prices,undefined,'Max',riskTestNow,true)
    expect(absent.status).toBe('ready')
    if (absent.status === 'ready') {
      expect(absent.riskFree.status).toBe('unavailable')
      expect(absent.maximumSharpe.status).toBe('unavailable')
      expect(absent.statistics.every(s => s.sharpe === null && s.capm === null)).toBe(true)
      expect(absent.statistics.every(s => Number.isFinite(s.volatility))).toBe(true)
    }
  })
})
