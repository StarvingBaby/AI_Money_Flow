import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { annualizedMeanReturn, annualizedReturn, annualizedVolatility, arithmeticMeanReturn, capmRegression, continuouslyCompoundedReturns, correlationMatrix, covarianceMatrix, cumulativeReturn, dailySimpleReturns, geometricMeanReturn, historicalSharpe, marketBeta, portfolioMoments, portfolioReturns, portfolioSharpe, sampleCovariance, validateCovariance, validateWeights, wealthIndex } from '../src/lib/quant'
import { efficientFrontier, maximumSharpePortfolio, minimumVarianceAtReturn, minimumVariancePortfolio } from '../src/lib/frontier'

const golden: { columns: number[][]; risk_free: number[]; sample_means: string[]; sample_covariance: string[][]; asset0_sharpe: string; capm_asset2_vs_asset1: { beta: string; daily_alpha: string; annual_alpha: string }; diagonal_optimizer: { means: number[]; covariance: number[][]; risk_free: number; gmv_weights: string[]; target_02_weights: string[]; target_02_variance: string; maximum_sharpe_weights: string[]; maximum_sharpe: string } } = JSON.parse(readFileSync('tests/fixtures/quant_golden.json', 'utf8'))
describe('historical quantitative conventions', () => {
  it('matches known discrete, CCR, compounded wealth and arithmetic/geometric returns', () => {
    const returns = dailySimpleReturns([100, 110, 99])
    expect(returns[0]).toBeCloseTo(.1, 14); expect(returns[1]).toBeCloseTo(-.1, 14)
    continuouslyCompoundedReturns([100, 110, 99]).forEach((v, i) => expect(Math.expm1(v)).toBeCloseTo(returns[i], 14))
    wealthIndex([.1, -.1]).forEach((value,i) => expect(value).toBeCloseTo([100,110,99][i],12))
    expect(cumulativeReturn([.1, -.1])).toBeCloseTo(-.01, 14)
    expect(arithmeticMeanReturn([.1, -.1])).toBe(0)
    expect(geometricMeanReturn([.1, -.1])).toBeCloseTo(Math.sqrt(.99) - 1, 14)
    expect(annualizedReturn([.1, -.1])).toBeCloseTo(.99 ** 126 - 1, 12)
    expect(annualizedMeanReturn([.01, .03])).toBeCloseTo(5.04, 12)
    expect(cumulativeReturn([-1, .5])).toBe(-1)
    expect(geometricMeanReturn([-1, .5])).toBe(-1)
  })
  it('matches independent exact-fraction sample covariance and annualization', () => {
    const matrix = covarianceMatrix(golden.columns), annual = covarianceMatrix(golden.columns, true)
    matrix.forEach((row, i) => row.forEach((v, j) => {
      expect(v).toBeCloseTo(Number(golden.sample_covariance[i][j]), 15)
      expect(v).toBe(matrix[j][i])
      expect(annual[i][j]).toBeCloseTo(v * 252, 14)
    }))
    expect(annualizedVolatility(golden.columns[0])).toBeCloseTo(Math.sqrt(Number(golden.sample_covariance[0][0]) * 252), 14)
    const correlation = correlationMatrix(golden.columns)
    expect(correlation[0][0]).toBeCloseTo(1, 14)
    expect(correlation[0][1]).toBe(correlation[1][0])
  })
  it('matches aligned Sharpe and excess-return CAPM OLS independent references', () => {
    expect(historicalSharpe(golden.columns[0], golden.risk_free)).toBeCloseTo(Number(golden.asset0_sharpe), 12)
    const fit = capmRegression(golden.columns[2], golden.columns[1], golden.risk_free)
    expect(fit.beta).toBeCloseTo(Number(golden.capm_asset2_vs_asset1.beta), 12)
    expect(fit.dailyAlpha).toBeCloseTo(Number(golden.capm_asset2_vs_asset1.daily_alpha), 12)
    expect(fit.annualizedAlpha).toBeCloseTo(Number(golden.capm_asset2_vs_asset1.annual_alpha), 12)
    expect(marketBeta([1, 2, 3], [2, 4, 6])).toBe(.5)
    const market = [.01,-.01,.02,-.02], rf = [.001,.002,.003,.004]
    const asset = market.map((r,i) => rf[i] + .001 + 1.5*(r-rf[i]))
    const known = capmRegression(asset,market,rf)
    expect(known.beta).toBeCloseTo(1.5,14); expect(known.dailyAlpha).toBeCloseTo(.001,14); expect(known.annualizedAlpha).toBeCloseTo(.252,12)
  })
  it('has defined zero-denominator behavior and rejects invalid/nonfinite samples', () => {
    expect(historicalSharpe([.1, .1, .1], [0, 0, 0])).toBeNull()
    expect(marketBeta([.1, .2], [.1, .1])).toBeNull()
    expect(capmRegression([.1, .2], [.1, .1], [0, 0])).toEqual({ beta: null, dailyAlpha: null, annualizedAlpha: null })
    expect(correlationMatrix([[.1, .1], [.1, .2]])[0][1]).toBeNull()
    for (const prices of [[100], [100, null as unknown as number], [100, 0], [100, Infinity], [1e-300, 1e300]]) expect(() => dailySimpleReturns(prices)).toThrow()
    expect(() => wealthIndex([-.1, -1.1])).toThrow()
    expect(() => sampleCovariance([1], [1])).toThrow()
    expect(() => covarianceMatrix([[1, 2], [1, 2, 3]])).toThrow()
    expect(() => historicalSharpe([.1, .2], [0])).toThrow()
    expect(() => annualizedReturn([1e100])).toThrow()
  })
  it('agrees between weighted daily returns and matrix portfolio variance/Sharpe', () => {
    const w = [.3, .3, .4], matrix = covarianceMatrix(golden.columns, true), means = golden.columns.map(annualizedMeanReturn)
    const series = portfolioReturns(golden.columns, w), moments = portfolioMoments(w, means, matrix)
    expect(moments.annualizedMean).toBeCloseTo(annualizedMeanReturn(series), 12)
    expect(moments.variance).toBeCloseTo(sampleCovariance(series, series) * 252, 14)
    expect(portfolioSharpe(golden.columns, w, golden.risk_free)).toBeCloseTo(historicalSharpe(series, golden.risk_free)!, 14)
    for (const weights of [[.3, .3, .3], [-.1, .5, .6], [0, 0, 2], [NaN, 0, 1]]) expect(() => validateWeights(weights, 3)).toThrow()
    expect(() => validateCovariance([[1, 2], [2, 1]])).toThrow()
    expect(() => validateCovariance([[1, 0], [.1, 1]])).toThrow()
    expect(() => validateCovariance([[NaN]])).toThrow()
  })
})

describe('exact three-asset long-only frontier', () => {
  const d = golden.diagonal_optimizer
  it('matches analytic GMV, constrained target and tangent-portfolio weights', () => {
    const gmv = minimumVariancePortfolio(d.means, d.covariance)
    gmv.weights.forEach((w, i) => expect(w).toBeCloseTo(Number(d.gmv_weights[i]), 12))
    const target = minimumVarianceAtReturn(d.means, d.covariance, .2)
    target.weights.forEach((w, i) => expect(w).toBeCloseTo(Number(d.target_02_weights[i]), 12))
    expect(target.variance).toBeCloseTo(Number(d.target_02_variance), 12)
    const maximum = maximumSharpePortfolio(d.means, d.covariance, d.risk_free)
    expect(maximum.status).toBe('ready')
    if (maximum.status === 'ready') {
      maximum.portfolio.weights.forEach((w, i) => expect(w).toBeCloseTo(Number(d.maximum_sharpe_weights[i]), 12))
      expect(maximum.sharpe).toBeCloseTo(Number(d.maximum_sharpe), 12)
      const p = maximum.portfolio, excessMean = p.annualizedMean - d.risk_free
      d.covariance.forEach((row,i) => expect(d.means[i]-d.risk_free - excessMean*row.reduce((sum,c,j) => sum+c*p.weights[j],0)/p.variance).toBeLessThanOrEqual(1e-12))
    }
    expect(() => minimumVarianceAtReturn(d.means, d.covariance, .5)).toThrow()
  })
  it('enforces active boundaries and only plots the upper efficient branch', () => {
    const target = minimumVarianceAtReturn(d.means, d.covariance, .29)
    expect(target.weights[0]).toBeCloseTo(0, 12)
    expect(target.weights[1]).toBeCloseTo(.1, 12)
    const frontier = efficientFrontier(d.means, d.covariance)
    expect(frontier[0].variance).toBeCloseTo(minimumVariancePortfolio(d.means, d.covariance).variance, 14)
    expect(frontier.at(-1)!.annualizedMean).toBeCloseTo(.3, 14)
    frontier.forEach((p, i) => {
      validateWeights(p.weights, 3)
      if (i) { expect(p.variance + 1e-14).toBeGreaterThanOrEqual(frontier[i-1].variance); expect(p.annualizedMean + 1e-14).toBeGreaterThanOrEqual(frontier[i-1].annualizedMean) }
    })
  })
  it('handles singular PSD, equal means, undefined Sharpe and negative excess means', () => {
    const identical = Array.from({ length: 3 }, () => [.04, .04, .04])
    expect(efficientFrontier(d.means, identical)).toHaveLength(1)
    const singular = maximumSharpePortfolio(d.means, identical, .02)
    expect(singular.status === 'ready' && singular.portfolio.weights).toEqual([0,0,1])
    expect(efficientFrontier([.1, .1, .1], d.covariance)).toHaveLength(1)
    expect(maximumSharpePortfolio(d.means, [[.04, -.04, 0], [-.04, .04, 0], [0, 0, .09]], .02).status).toBe('unavailable')
    expect(maximumSharpePortfolio(d.means, [[0,0,0],[0,0,0],[0,0,0]], .4).status).toBe('unavailable')
    const negative = maximumSharpePortfolio([-.3, -.2, -.1], d.covariance, 0)
    expect(negative.status === 'ready' && negative.portfolio.weights).toEqual([0, 0, 1])
    expect(() => efficientFrontier(d.means, [[1,2,0],[2,1,0],[0,0,1]])).toThrow()
  })
  it('beats an independent dense simplex grid and is deterministic', () => {
    const covariance = [[.04,.01,.005],[.01,.09,.02],[.005,.02,.16]], means = [.1,.2,.3], rf = .02
    const maximum = maximumSharpePortfolio(means, covariance, rf), gmv = minimumVariancePortfolio(means, covariance)
    if (maximum.status !== 'ready') throw new Error('No optimum')
    for (let i = 0; i <= 100; i++) for (let j = 0; j <= 100-i; j++) {
      const w = [i/100, j/100, (100-i-j)/100]
      const variance = w.reduce((sum, a, x) => sum + a * w.reduce((row, b, y) => row + b * covariance[x][y], 0), 0)
      const ret = w.reduce((sum, a, x) => sum + a * means[x], 0)
      expect(maximum.sharpe + 1e-12).toBeGreaterThanOrEqual((ret-rf)/Math.sqrt(variance))
      expect(gmv.variance).toBeLessThanOrEqual(variance + 1e-12)
    }
    expect(maximum).toEqual(maximumSharpePortfolio(means, covariance, rf))
  })
})
