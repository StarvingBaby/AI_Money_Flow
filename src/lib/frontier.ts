import { dot, finite, portfolioMoments, quadratic, QuantError, validateCovariance, vector } from './quant'

export interface FrontierPoint { weights: number[]; annualizedMean: number; variance: number; volatility: number }
type Matrix = readonly (readonly number[])[]
const vertices = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
function inputs(means: readonly number[], covariance: Matrix) {
  vector(means, 3)
  if (means.length !== 3) throw new QuantError('This exact simplex optimizer supports three assets.')
  validateCovariance(covariance, 3)
}
function point(weights: number[], means: readonly number[], covariance: Matrix): FrontierPoint {
  const clean = weights.map(w => Math.max(0, Math.min(1, w))), sum = clean.reduce((a, b) => a + b, 0)
  const normalized = clean.map(w => w / sum)
  return { weights: normalized, ...portfolioMoments(normalized, means, covariance) }
}
function minimum(points: FrontierPoint[], covariance: Matrix) {
  const tolerance = Math.max(...covariance.flat().map(Math.abs)) * Number.EPSILON * 256
  return points.reduce((best, p) => p.variance < best.variance - tolerance || Math.abs(p.variance - best.variance) <= tolerance && p.annualizedMean > best.annualizedMean ? p : best)
}
export function minimumVariancePortfolio(means: readonly number[], covariance: Matrix): FrontierPoint {
  inputs(means, covariance)
  const candidates = vertices.map(w => point(w, means, covariance))
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    const a = covariance[i][i] + covariance[j][j] - 2 * covariance[i][j]
    if (a > 0) {
      const t = Math.max(0, Math.min(1, (covariance[j][j] - covariance[i][j]) / a))
      const w = [0, 0, 0]; w[i] = t; w[j] = 1 - t
      candidates.push(point(w, means, covariance))
    }
  }
  const a = covariance[0][0] - 2 * covariance[0][2] + covariance[2][2], b = covariance[0][1] - covariance[0][2] - covariance[1][2] + covariance[2][2], c = covariance[1][1] - 2 * covariance[1][2] + covariance[2][2]
  const d = covariance[0][2] - covariance[2][2], e = covariance[1][2] - covariance[2][2], determinant = a * c - b * b
  if (determinant > Number.EPSILON * 64 * Math.max(a * c, b * b)) {
    const x = (b * e - c * d) / determinant, y = (b * d - a * e) / determinant
    if (x >= 0 && y >= 0 && x + y <= 1) candidates.push(point([x, y, 1 - x - y], means, covariance))
  }
  return minimum(candidates, covariance)
}

// With sum(w)=1 and mu.w=target, a three-asset simplex slice is a line
// segment. Minimize its scalar convex quadratic exactly, including singular C.
export function minimumVarianceAtReturn(means: readonly number[], covariance: Matrix, target: number): FrontierPoint {
  inputs(means, covariance); finite(target)
  const meanTolerance = Number.EPSILON * 256 * Math.max(...means.map(Math.abs), Math.abs(target), Number.MIN_VALUE)
  if (target < Math.min(...means) - meanTolerance || target > Math.max(...means) + meanTolerance) throw new QuantError('Target return is infeasible.')
  const endpoints: number[][] = []
  for (let i = 0; i < 3; i++) if (Math.abs(means[i] - target) <= meanTolerance) endpoints.push([...vertices[i]])
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    if (means[i] === means[j]) continue
    const t = (target - means[j]) / (means[i] - means[j])
    if (t >= 0 && t <= 1) { const w = [0, 0, 0]; w[i] = t; w[j] = 1 - t; endpoints.push(w) }
  }
  if (Math.max(...means) - Math.min(...means) <= meanTolerance) return minimumVariancePortfolio(means, covariance)
  if (!endpoints.length) throw new QuantError('No feasible portfolio for target.')
  let left = endpoints[0], right = left, distance = 0
  for (const a of endpoints) for (const b of endpoints) { const d = a.reduce((sum, w, i) => sum + (w - b[i]) ** 2, 0); if (d > distance) { left = a; right = b; distance = d } }
  const direction = right.map((v, i) => v - left[i]), curvature = quadratic(direction, covariance)
  const slope = dot(direction, covariance.map(row => dot(row, left)))
  const t = curvature > 0 ? Math.max(0, Math.min(1, -slope / curvature)) : slope < 0 ? 1 : 0
  return minimum([point(left, means, covariance), point(right, means, covariance), point(left.map((w, i) => w + t * direction[i]), means, covariance)], covariance)
}
export function efficientFrontier(means: readonly number[], covariance: Matrix, count = 41) {
  if (!Number.isInteger(count) || count < 2 || count > 201) throw new QuantError('Frontier resolution must be 2–201.')
  const gmv = minimumVariancePortfolio(means, covariance), highest = Math.max(...means)
  if (gmv.annualizedMean === highest) return [gmv]
  return Array.from({ length: count }, (_, i) => minimumVarianceAtReturn(means, covariance, gmv.annualizedMean + (highest - gmv.annualizedMean) * i / (count - 1)))
}

function solve3(matrix: Matrix, values: number[]): number[] | null {
  const a = matrix.map((r, i) => [...r, values[i]]), scale = Math.max(...matrix.flat().map(Math.abs))
  for (let k = 0; k < 3; k++) {
    let pivot = k
    for (let i = k + 1; i < 3; i++) if (Math.abs(a[i][k]) > Math.abs(a[pivot][k])) pivot = i
    if (Math.abs(a[pivot][k]) <= scale * Number.EPSILON * 128) return null
    ;[a[k], a[pivot]] = [a[pivot], a[k]]
    const divisor = a[k][k]
    for (let j = k; j < 4; j++) a[k][j] /= divisor
    for (let i = 0; i < 3; i++) if (i !== k) { const factor = a[i][k]; for (let j = k; j < 4; j++) a[i][j] -= factor * a[k][j] }
  }
  return a.map(row => row[3])
}
export function maximumSharpePortfolio(means: readonly number[], covariance: Matrix, annualRiskFreeMean: number): { status: 'ready'; portfolio: FrontierPoint; sharpe: number } | { status: 'unavailable'; reason: string } {
  inputs(means, covariance); finite(annualRiskFreeMean)
  const gmv = minimumVariancePortfolio(means, covariance)
  const tolerance = Math.max(...covariance.flat().map(Math.abs)) * Number.EPSILON * 256
  if (gmv.variance <= tolerance && gmv.annualizedMean > annualRiskFreeMean) return { status: 'unavailable', reason: 'A numerically zero-volatility positive-excess portfolio prevents a reliable finite maximum Sharpe estimate.' }
  const excess = means.map(m => m - annualRiskFreeMean), candidates = vertices.map(w => point(w, means, covariance))
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    const A = excess[j], B = excess[i] - excess[j], a = covariance[i][i] + covariance[j][j] - 2 * covariance[i][j], b = 2 * (covariance[i][j] - covariance[j][j]), c = covariance[j][j]
    const denominator = B * b - 2 * A * a
    if (denominator !== 0) {
      const t = (A * b - 2 * B * c) / denominator
      if (t > 0 && t < 1) { const w = [0, 0, 0]; w[i] = t; w[j] = 1 - t; candidates.push(point(w, means, covariance)) }
    }
  }
  const solution = solve3(covariance, excess)
  if (solution) {
    const sum = solution.reduce((a, b) => a + b, 0), weights = solution.map(w => w / sum)
    if (sum !== 0 && weights.every(w => Number.isFinite(w) && w >= 0 && w <= 1)) candidates.push(point(weights, means, covariance))
  }
  const valid = candidates.filter(p => p.variance > tolerance).map(p => ({ portfolio: p, sharpe: finite((p.annualizedMean - annualRiskFreeMean) / p.volatility) }))
  if (!valid.length) return { status: 'unavailable', reason: 'No positive-volatility portfolio; Sharpe is undefined.' }
  const best = valid.reduce((a, b) => b.sharpe > a.sharpe ? b : a)
  if (best.sharpe > 0) {
    // Concave SOC optimality certificate: e.w - S*sqrt(w'Cw) <= 0 for
    // every simplex portfolio when all supporting-plane gradients <= 0.
    // Reject an uncertifiable ill-conditioned candidate instead of silently
    // presenting a boundary approximation as the global maximum.
    const p = best.portfolio, numerator = p.annualizedMean - annualRiskFreeMean
    const gradient = excess.map((e, i) => finite(e - numerator * dot(covariance[i], p.weights) / p.variance))
    const bound = Number.EPSILON * 2048 * Math.max(...excess.map(Math.abs), ...gradient.map(Math.abs), Number.MIN_VALUE)
    if (gradient.some(g => g > bound)) return { status: 'unavailable', reason: 'Maximum Sharpe cannot be certified at the covariance conditioning tolerance.' }
  }
  return { status: 'ready', ...best }
}
