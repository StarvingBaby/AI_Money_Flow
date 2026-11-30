// Pure historical statistics. Decimal returns throughout; never percentages.
export const SESSIONS_PER_YEAR = 252
export class QuantError extends Error {}
export function finite(value: number): number {
  if (!Number.isFinite(value)) throw new QuantError('Calculation is nonfinite or exceeds numerical limits.')
  return value
}
export function vector(values: readonly number[], minimum = 1) {
  if (values.length < minimum || !values.every(Number.isFinite)) throw new QuantError(`At least ${minimum} finite observations required.`)
}
export function mean(values: readonly number[]): number {
  vector(values)
  let sum = 0, correction = 0
  for (const value of values) { const y = value - correction, next = sum + y; correction = (next - sum) - y; sum = next }
  return finite(sum / values.length)
}
function simple(values: readonly number[]) {
  vector(values)
  if (values.some(v => v < -1)) throw new QuantError('Simple returns cannot be below -100%.')
}
function levels(prices: readonly number[]) {
  vector(prices, 2)
  if (prices.some(p => p <= 0)) throw new QuantError('Prices must be positive; missing prices cannot be filled.')
}
export function dailySimpleReturns(prices: readonly number[]) {
  levels(prices)
  return prices.slice(1).map((p, i) => finite(p / prices[i] - 1))
}
export function continuouslyCompoundedReturns(prices: readonly number[]) {
  levels(prices)
  return prices.slice(1).map((p, i) => finite(Math.log(p) - Math.log(prices[i])))
}
export function wealthIndex(returns: readonly number[], initial = 100) {
  simple(returns)
  if (!Number.isFinite(initial) || initial <= 0) throw new QuantError('Initial wealth must be positive.')
  const wealth = [initial]
  for (const r of returns) wealth.push(finite(wealth.at(-1)! * (1 + r)))
  return wealth
}
export function cumulativeReturn(returns: readonly number[]) { return finite(wealthIndex(returns, 1).at(-1)! - 1) }
export function arithmeticMeanReturn(returns: readonly number[]) { simple(returns); return mean(returns) }
export function geometricMeanReturn(returns: readonly number[]) {
  simple(returns)
  return returns.includes(-1) ? -1 : finite(Math.expm1(mean(returns.map(Math.log1p))))
}
export function annualizedMeanReturn(returns: readonly number[]) { return finite(arithmeticMeanReturn(returns) * SESSIONS_PER_YEAR) }
export function annualizedReturn(returns: readonly number[]) {
  simple(returns)
  return returns.includes(-1) ? -1 : finite(Math.expm1(mean(returns.map(Math.log1p)) * SESSIONS_PER_YEAR))
}
export function sampleCovariance(a: readonly number[], b: readonly number[]): number {
  vector(a, 2); vector(b, 2)
  if (a.length !== b.length) throw new QuantError('Samples must use the same aligned observations.')
  // Center on the first value before estimating the mean: constant vectors
  // have exactly zero variance, without an arbitrary volatility floor.
  const x = a.map(v => finite(v - a[0])), y = b.map(v => finite(v - b[0]))
  const mx = mean(x), my = mean(y)
  return finite(mean(x.map((v, i) => finite((v - mx) * (y[i] - my)))) * a.length / (a.length - 1))
}
export function annualizedVolatility(returns: readonly number[]) { simple(returns); return finite(Math.sqrt(sampleCovariance(returns, returns) * SESSIONS_PER_YEAR)) }
export function covarianceMatrix(columns: readonly (readonly number[])[], annualized = false) {
  if (!columns.length) throw new QuantError('No asset columns.')
  return columns.map(a => columns.map(b => finite(sampleCovariance(a, b) * (annualized ? SESSIONS_PER_YEAR : 1))))
}
export function correlationMatrix(columns: readonly (readonly number[])[]) {
  const covariance = covarianceMatrix(columns)
  return covariance.map((row, i) => row.map((c, j) => {
    const denominator = Math.sqrt(covariance[i][i]) * Math.sqrt(covariance[j][j])
    if (denominator === 0) return null
    const correlation = finite(c / denominator)
    if (Math.abs(correlation) > 1 + 1e-12) throw new QuantError('Invalid correlation.')
    return Math.max(-1, Math.min(1, correlation))
  }))
}
export function marketBeta(asset: readonly number[], market: readonly number[]) {
  const covariance = sampleCovariance(asset, market), variance = sampleCovariance(market, market)
  return variance === 0 ? null : finite(covariance / variance)
}
function excessReturns(returns: readonly number[], riskFree: readonly number[]) {
  simple(returns); vector(riskFree)
  if (returns.length !== riskFree.length || riskFree.some(v => v <= -1)) throw new QuantError('Risk-free returns must match every return observation.')
  return returns.map((r, i) => finite(r - riskFree[i]))
}
export function historicalSharpe(returns: readonly number[], riskFree: readonly number[]) {
  const excess = excessReturns(returns, riskFree), vol = annualizedVolatility(returns)
  return vol === 0 ? null : finite(mean(excess) * SESSIONS_PER_YEAR / vol)
}
export function capmRegression(asset: readonly number[], market: readonly number[], riskFree: readonly number[]) {
  const y = excessReturns(asset, riskFree), x = excessReturns(market, riskFree)
  const beta = marketBeta(y, x)
  if (beta === null) return { beta: null, dailyAlpha: null, annualizedAlpha: null }
  const dailyAlpha = finite(mean(y) - beta * mean(x))
  return { beta, dailyAlpha, annualizedAlpha: finite(dailyAlpha * SESSIONS_PER_YEAR) }
}
export function validateWeights(weights: readonly number[], count: number) {
  if (weights.length !== count || !count || weights.some(w => !Number.isFinite(w) || w < 0 || w > 1) || Math.abs(weights.reduce((a, b) => a + b, 0) - 1) > 1e-12) throw new QuantError('Long-only weights must sum to one.')
}
export function dot(a: readonly number[], b: readonly number[]) {
  if (a.length !== b.length) throw new QuantError('Vector dimensions differ.')
  return finite(a.reduce((sum, v, i) => sum + finite(v * b[i]), 0))
}
export function quadratic(weights: readonly number[], covariance: readonly (readonly number[])[]) { return dot(weights, covariance.map(row => dot(row, weights))) }
export function validateCovariance(matrix: readonly (readonly number[])[], count = matrix.length) {
  if (!count || matrix.length !== count || matrix.some(r => r.length !== count || r.some(v => !Number.isFinite(v)))) throw new QuantError('Invalid covariance dimensions/values.')
  const scale = Math.max(...matrix.flat().map(Math.abs)), tolerance = scale * Number.EPSILON * 128 * count
  for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) if (Math.abs(matrix[i][j] - matrix[j][i]) > tolerance) throw new QuantError('Covariance must be symmetric.')
  // Pivoted Schur-complement PSD test; no diagonal loading or silent repair.
  const residual = matrix.map(r => [...r])
  for (let k = 0; k < count; k++) {
    let pivot = k
    for (let i = k + 1; i < count; i++) if (residual[i][i] > residual[pivot][pivot]) pivot = i
    ;[residual[k], residual[pivot]] = [residual[pivot], residual[k]]
    for (const row of residual) [row[k], row[pivot]] = [row[pivot], row[k]]
    if (residual[k][k] < -tolerance) throw new QuantError('Covariance is not positive semidefinite.')
    if (residual[k][k] <= tolerance) {
      if (residual.slice(k).some(row => row.slice(k).some(v => Math.abs(v) > tolerance))) throw new QuantError('Covariance is not positive semidefinite.')
      break
    }
    for (let i = k + 1; i < count; i++) for (let j = i; j < count; j++) residual[j][i] = residual[i][j] = finite(residual[i][j] - residual[i][k] * residual[j][k] / residual[k][k])
  }
  return tolerance
}
export function portfolioMoments(weights: readonly number[], annualMeans: readonly number[], annualCovariance: readonly (readonly number[])[]) {
  vector(annualMeans); validateWeights(weights, annualMeans.length)
  const tolerance = validateCovariance(annualCovariance, weights.length)
  const variance = quadratic(weights, annualCovariance)
  if (variance < -tolerance) throw new QuantError('Materially negative portfolio variance.')
  return { annualizedMean: dot(weights, annualMeans), variance: Math.max(0, variance), volatility: finite(Math.sqrt(Math.max(0, variance))) }
}
export function portfolioReturns(columns: readonly (readonly number[])[], weights: readonly number[]) {
  validateWeights(weights, columns.length)
  columns.forEach(c => { simple(c); if (c.length !== columns[0].length) throw new QuantError('Unaligned portfolio samples.') })
  return columns[0].map((_, i) => dot(weights, columns.map(c => c[i])))
}
export function portfolioSharpe(columns: readonly (readonly number[])[], weights: readonly number[], riskFree: readonly number[]) {
  return historicalSharpe(portfolioReturns(columns, weights), riskFree)
}
