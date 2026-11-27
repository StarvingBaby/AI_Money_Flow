// UI allocation constraints only. No return, risk, or forecast calculations.
export type Weights = [number, number, number]
export const DEFAULT_WEIGHTS: Weights = [30, 30, 40]

export function updateWeight(current: Weights, index: 0 | 1, input: number): Weights {
  if (!Number.isFinite(input)) return current
  const value = Math.max(0, Math.min(100, Math.round(input)))
  if (index === 0) {
    const second = Math.min(current[1], 100 - value)
    return [value, second, 100 - value - second]
  }
  const first = Math.min(current[0], 100 - value)
  return [first, value, 100 - first - value]
}

export const presets = {
  Bear: { growth: -10, margin: 25, discount: 14 },
  Base: { growth: 20, margin: 40, discount: 10 },
  Bull: { growth: 45, margin: 55, discount: 8 },
} as const
export type Scenario = { growth: number; margin: number; discount: number }
export type Page = 'capital' | 'risk' | 'outlook'
export function pageFromHash(hash: string): Page {
  const value = hash.replace(/^#\/?/, '')
  return value === 'risk' || value === 'outlook' ? value : 'capital'
}
