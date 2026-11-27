import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parsePriceDataset } from '../src/lib/marketData'

const fixture = JSON.parse(readFileSync('tests/fixtures/market_prices.json', 'utf8'))

describe('future price contract (no production price ingestion)', () => {
  it('accepts the shared synthetic contract only with explicit fixture permission', () => {
    expect(parsePriceDataset(fixture, true).observations).toHaveLength(9)
    expect(() => parsePriceDataset(fixture)).toThrow('fixtures cannot be published')
    const relabeled = structuredClone(fixture)
    relabeled.purpose = 'reported'
    expect(() => parsePriceDataset(relabeled)).toThrow('redistribution rights')
  })
  it('rejects missing sessions, invalid adjustments, values, and action evidence', () => {
    for (const mutate of [
      (d: typeof fixture) => { d.observations.pop() },
      (d: typeof fixture) => { d.observations[0].adjusted_close = 0 },
      (d: typeof fixture) => { d.observations[0].raw_close = NaN },
      (d: typeof fixture) => { d.observations[0].raw_close = null },
      (d: typeof fixture) => { d.source.attribution = {} },
      (d: typeof fixture) => { d.adjustment.kind = 'split_only' },
      (d: typeof fixture) => { d.corporate_actions.pop() },
      (d: typeof fixture) => { d.corporate_actions[0].value = 10 },
    ]) {
      const data = structuredClone(fixture)
      mutate(data)
      expect(() => parsePriceDataset(data, true)).toThrow()
    }
  })
  it('retains unavailable observations as null with a reason', () => {
    const data = structuredClone(fixture)
    data.observations[0].adjusted_close = null
    data.observations[0].missing_reason = 'Provider observation unavailable'
    expect(parsePriceDataset(data, true).observations[0].adjusted_close).toBeNull()
  })
})
