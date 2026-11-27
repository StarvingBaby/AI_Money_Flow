import { describe, expect, it } from 'vitest'
import { DEFAULT_WEIGHTS, pageFromHash, updateWeight, type Weights } from '../src/lib/uiState'

describe('allocation UI constraints', () => {
  it('keeps long-only allocations at exactly 100 through all whole-percent inputs', () => {
    let weights: Weights = [...DEFAULT_WEIGHTS]
    for (let first = -10; first <= 110; first++) {
      for (let second = -10; second <= 110; second++) {
        weights = updateWeight(updateWeight(weights, 0, first), 1, second)
        expect(weights.reduce((a, b) => a + b, 0)).toBe(100)
        expect(weights.every(w => Number.isInteger(w) && w >= 0 && w <= 100)).toBe(true)
      }
    }
  })
  it('honors the last changed input and reduces the other when necessary', () => {
    expect(updateWeight([30, 30, 40], 0, 90)).toEqual([90, 10, 0])
    expect(updateWeight([90, 10, 0], 1, 80)).toEqual([20, 80, 0])
    expect(updateWeight([20, 80, 0], 0, NaN)).toEqual([20, 80, 0])
  })
})
describe('static hash routes', () => {
  it('supports direct routes and safe unknown-route fallback', () => {
    expect(pageFromHash('#/risk')).toBe('risk')
    expect(pageFromHash('#/outlook')).toBe('outlook')
    expect(pageFromHash('#/unknown')).toBe('capital')
    expect(pageFromHash('')).toBe('capital')
  })
})
