import type { PriceDataset, RatesDataset } from '../types/marketData'
import { parsePriceDataset } from './marketData'
import { annualizedMeanReturn, annualizedReturn, annualizedVolatility, capmRegression, correlationMatrix, covarianceMatrix, cumulativeReturn, dailySimpleReturns, finite, historicalSharpe, marketBeta, mean, QuantError, SESSIONS_PER_YEAR } from './quant'
import { efficientFrontier, maximumSharpePortfolio } from './frontier'

export type RiskPeriod = '3M' | '1Y' | '3Y' | 'Max'
const DAY = 86400000
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const day = (v: unknown): v is string => text(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const timestamp = (v: unknown): v is string => text(v) && /(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))
function requireData(condition: unknown, message: string): asserts condition { if (!condition) throw new QuantError(message) }

export function parseRatesDataset(input: unknown): RatesDataset {
  requireData(object(input) && input.schema_version === 1 && input.kind === 'risk_free_rates' && input.series_id === 'DGS3MO' && text(input.dataset_version) && day(input.requested_start) && day(input.requested_end) && day(input.latest_observation_date) && timestamp(input.generated_at) && timestamp(input.last_successful_update) && object(input.source) && object(input.policy) && Array.isArray(input.observations), 'Invalid risk-free dataset metadata.')
  const source = input.source, policy = input.policy
  requireData(source.provider === 'FRED' && source.source_url === 'https://fred.stlouisfed.org/series/DGS3MO' && source.unit === 'percent_per_annum' && source.basis === 'investment_basis' && source.frequency === 'daily' && source.seasonal_adjustment === 'not_seasonally_adjusted' && source.rights === 'public_domain_citation_requested' && source.license_url === 'https://fred.stlouisfed.org/legal/' && timestamp(source.retrieved_at) && source.retrieved_at === input.last_successful_update && ['agency', 'release', 'attribution', 'raw_sha256'].every(k => text(source[k])), 'Invalid risk-free source, unit or timestamp.')
  requireData(text(source.download_url) && /^https:\/\/(fred\.stlouisfed\.org\/graph\/fredgraph\.csv|api\.stlouisfed\.org\/fred\/series\/observations)\?/.test(source.download_url) && !/api_key|token|password/i.test(source.download_url), 'Invalid risk-free download provenance.')
  requireData(policy.version === 'dgs3mo-annual-yield-v1' && policy.sessions_per_year === 252 && policy.max_observation_age_calendar_days === 7 && policy.alignment === 'latest_nonmissing_observation_strictly_before_return_date' && policy.vintage === 'latest_revised_history_not_point_in_time' && policy.daily_conversion === '(1 + yield_percent / 100) ** (1 / 252) - 1' && policy.conversion_status === 'documented_only_not_calculated', 'Unsupported risk-free alignment/conversion policy.')
  const first = Date.parse(input.requested_start), last = Date.parse(input.requested_end)
  requireData(first <= last && input.observations.length === (last - first) / DAY + 1, 'Risk-free calendar is incomplete.')
  const known: string[] = []
  for (const [i, row] of input.observations.entries()) {
    requireData(object(row) && row.observation_date === new Date(first + i * DAY).toISOString().slice(0, 10), 'Risk-free dates are duplicate, missing or unordered.')
    const raw = row.original_value
    requireData(raw === null || typeof raw === 'string', 'Invalid original risk-free quote.')
    const missing = raw === null || raw === '' || raw === '.'
    if (missing) requireData(row.yield_percent === null && row.status === (raw === null ? 'no_observation' : 'source_missing') && text(row.missing_reason), 'Missing risk-free values must remain null.')
    else {
      requireData(text(raw) && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw.trim()) && Number.isFinite(Number(raw)) && typeof row.yield_percent === 'number' && row.yield_percent === Number(raw) && row.yield_percent > -100 && row.yield_percent <= 100 && row.status === 'reported' && row.missing_reason === null, 'Invalid annualized risk-free quote.')
      known.push(String(row.observation_date))
    }
  }
  requireData(known.at(-1) === input.latest_observation_date, 'Risk-free latest observation metadata disagrees.')
  return input as unknown as RatesDataset
}
export type AlignedRiskFree = { status: 'ready'; values: number[]; sourceDates: string[]; checkedAt: string; datasetVersion: string } | { status: 'unavailable'; reason: string }
export function alignRiskFree(returnDates: readonly string[], input: unknown, now = Date.now()): AlignedRiskFree {
  try {
    const rates = parseRatesDataset(input)
    requireData(Date.parse(rates.requested_end) <= now && Date.parse(rates.latest_observation_date) <= now, 'Risk-free observations cannot be future-dated.')
    requireData(Number.isFinite(now) && Date.parse(rates.last_successful_update) <= now + 300000 && Date.parse(rates.generated_at) <= now + 300000 && now - Date.parse(rates.last_successful_update) <= 72 * 3600000, 'Risk-free source check is stale or future-dated.')
    requireData(returnDates.length > 0 && returnDates.every((d, i) => day(d) && (!i || d > returnDates[i - 1])), 'Return dates must be unique and ordered.')
    const known = rates.observations.filter(r => r.yield_percent !== null)
    let cursor = -1
    const values: number[] = [], sourceDates: string[] = []
    for (const date of returnDates) {
      while (cursor + 1 < known.length && known[cursor + 1].observation_date < date) cursor++
      const row = known[cursor]
      requireData(row && Date.parse(date) <= Date.parse(rates.requested_end) && Date.parse(date) <= now && (Date.parse(date) - Date.parse(row.observation_date)) / DAY <= 7, 'Missing or older-than-seven-day prior risk-free observation; no fallback rate used.')
      sourceDates.push(row.observation_date)
      values.push(finite(Math.expm1(Math.log1p(row.yield_percent! / 100) / SESSIONS_PER_YEAR)))
    }
    return { status: 'ready', values, sourceDates, checkedAt: rates.last_successful_update, datasetVersion: rates.dataset_version }
  } catch (error) { return { status: 'unavailable', reason: error instanceof Error ? error.message : 'Risk-free rates unavailable.' } }
}

function cutoff(end: string, period: RiskPeriod) {
  if (period === 'Max') return null
  const d = new Date(end), originalDay = d.getUTCDate()
  d.setUTCDate(1)
  if (period === '3M') d.setUTCMonth(d.getUTCMonth() - 3)
  else d.setUTCFullYear(d.getUTCFullYear() - (period === '1Y' ? 1 : 3))
  const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(originalDay, days))
  return d.toISOString().slice(0, 10)
}
export function alignedPriceReturns(data: PriceDataset, period: RiskPeriod) {
  const sessions = data.expected_sessions, end = sessions.at(-1)
  requireData(end && ['3M', '1Y', '3Y', 'Max'].includes(period), 'No valid price window.')
  requireData(sessions.every((d, i) => day(d) && (!i || d > sessions[i-1])), 'Expected sessions must be valid, unique and ordered.')
  const start = cutoff(end, period)
  let first = start ? sessions.findIndex(d => d >= start) : 1
  if (start && sessions[0] >= start) throw new QuantError('Selected history is unavailable: a prior close before the window is required.')
  first = Math.max(1, first)
  const dates = sessions.slice(first), priceDates = sessions.slice(first - 1)
  requireData(dates.length >= 20, 'At least 20 aligned daily returns are required.')
  const columns = data.tickers.map(ticker => {
    const lookup = new Map(data.observations.filter(r => r.ticker === ticker).map(r => [r.session_date, r]))
    const prices = priceDates.map(date => {
      const row = lookup.get(date)
      requireData(row && row.adjusted_close !== null && row.raw_close !== null && Number.isFinite(row.adjusted_close) && row.adjusted_close > 0 && Number.isFinite(row.raw_close) && row.raw_close > 0, `${ticker}: missing price/session; no filling or multiday bridging permitted.`)
      return row.adjusted_close
    })
    return dailySimpleReturns(prices)
  })
  return { dates, priceDates, columns }
}
export function buildMarketAnalysis(pricesInput: unknown, ratesInput: unknown, period: RiskPeriod, now = Date.now(), allowFixture = false) {
  try {
    requireData(pricesInput, 'Licensed price history is not connected. Public redistribution authorization remains unverified.')
    const prices = parsePriceDataset(pricesInput, allowFixture)
    requireData(Date.parse(prices.as_of) <= now && Date.parse(prices.source.retrieved_at) <= now + 300000 && now - Date.parse(prices.source.retrieved_at) <= 72 * 3600000, 'Price source check is stale or future-dated.')
    const aligned = alignedPriceReturns(prices, period), riskFree = alignRiskFree(aligned.dates, ratesInput, now)
    const means = aligned.columns.map(annualizedMeanReturn), covariance = covarianceMatrix(aligned.columns, true)
    const annualRiskFreeMean = riskFree.status === 'ready' ? finite(mean(riskFree.values) * SESSIONS_PER_YEAR) : null
    const statistics = aligned.columns.map(series => ({ cumulative: cumulativeReturn(series), annualizedGeometric: annualizedReturn(series), annualizedMean: annualizedMeanReturn(series), volatility: annualizedVolatility(series), beta: marketBeta(series, aligned.columns[2]), sharpe: riskFree.status === 'ready' ? historicalSharpe(series, riskFree.values) : null, capm: riskFree.status === 'ready' ? capmRegression(series, aligned.columns[2], riskFree.values) : null }))
    return { status: 'ready' as const, prices, ...aligned, riskFree, means, covariance, correlation: correlationMatrix(aligned.columns), statistics, frontier: efficientFrontier(means, covariance), maximumSharpe: annualRiskFreeMean === null ? { status: 'unavailable' as const, reason: riskFree.status === 'unavailable' ? riskFree.reason : 'Risk-free data unavailable.' } : maximumSharpePortfolio(means, covariance, annualRiskFreeMean) }
  } catch (error) { return { status: 'unavailable' as const, reason: error instanceof Error ? error.message : 'Market analysis unavailable.' } }
}
export type MarketAnalysis = Extract<ReturnType<typeof buildMarketAnalysis>, { status: 'ready' }>
