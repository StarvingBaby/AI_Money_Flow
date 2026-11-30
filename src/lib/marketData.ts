import type { PriceDataset } from '../types/marketData'

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const day = (v: unknown): v is string => text(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const timestamp = (v: unknown) => text(v) && /(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))
const https = (v: unknown) => {
  if (!text(v)) return false
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !u.search } catch { return false }
}
const number = (v: unknown, positive = false) => typeof v === 'number' && Number.isFinite(v) && (positive ? v > 0 : v >= 0)
function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Price contract rejected: ${message}`)
}

// Used by the analytics boundary; ingestion remains blocked. Fixtures are test opt-in only.
export function parsePriceDataset(data: unknown, allowFixture = false): PriceDataset {
  ensure(object(data) && data.schema_version === 1 && data.kind === 'equity_prices' && text(data.dataset_version) && day(data.as_of), 'unsupported schema')
  const tickers = ['NVDA', 'SOXX', 'SPY']
  const asOf = data.as_of
  ensure(JSON.stringify(data.tickers) === JSON.stringify(tickers), 'missing instruments')
  const fixture = data.purpose === 'illustrative_fixture'
  ensure((data.purpose === 'reported' || fixture) && (!fixture || allowFixture), 'fixtures cannot be published')
  ensure(object(data.source) && object(data.source.rights) && object(data.adjustment), 'missing source metadata')
  const source = data.source, rights = source.rights as Record<string, unknown>, adjustment = data.adjustment
  ensure(['source_id', 'provider', 'attribution'].every(k => text(source[k])) && https(source.source_url) && timestamp(source.retrieved_at) && https(data.calendar_source_url), 'invalid source metadata')
  const permissions = ['public_display', 'downloadable_json', 'derived_series']
  ensure(https(rights.evidence_url) && timestamp(rights.reviewed_at) && permissions.every(k => typeof rights[k] === 'boolean'), 'invalid rights evidence')
  ensure(rights.status === (fixture ? 'fixture_only' : 'verified') && (fixture || permissions.every(k => rights[k] === true)), 'all redistribution rights must be verified')
  ensure(text(adjustment.version) && text(adjustment.description) && https(adjustment.methodology_url) && day(adjustment.anchor_date) && adjustment.anchor_date <= data.as_of, 'invalid adjustment metadata')
  ensure(adjustment.kind === 'split_and_dividend_adjusted' && adjustment.dividend_reinvestment === 'provider_adjusted_proxy', 'split and dividend adjustment required')
  ensure(Array.isArray(data.expected_sessions) && data.expected_sessions.length > 0 && data.expected_sessions.every(day), 'invalid session calendar')
  const sessions = data.expected_sessions as string[]
  ensure(sessions.every((d, i) => d <= asOf && (!i || d > sessions[i - 1])), 'duplicate or unordered sessions')
  ensure(fixture || Date.parse(data.as_of) - Date.parse(sessions[0]) >= 1096 * 86400000, 'three years plus prior close required')
  ensure(Array.isArray(data.observations) && data.observations.length === sessions.length * 3 && Array.isArray(data.corporate_actions), 'missing observations')
  const lookup = new Map<string, Record<string, unknown>>()
  for (const [index, row] of data.observations.entries()) {
    ensure(object(row), 'invalid observation')
    ensure(row.ticker === tickers[Math.floor(index / sessions.length)] && row.session_date === sessions[index % sessions.length] && row.currency === 'USD' && row.source_id === source.source_id, 'ticker/session/unit mismatch')
    ensure(number(row.split_ratio, true) && number(row.dividend_cash), 'invalid corporate action')
    ensure([row.raw_close, row.adjusted_close].every(v => v === null || number(v, true)), 'nonpositive/nonfinite price')
    const missing = row.raw_close === null || row.adjusted_close === null
    ensure(missing ? text(row.missing_reason) : row.missing_reason === null, 'invalid missing-data reason')
    lookup.set(`${row.ticker}:${row.session_date}`, row)
  }
  const actions = new Set<string>()
  for (const action of data.corporate_actions) {
    ensure(object(action), 'invalid action evidence')
    const key = `${action.ticker}:${action.ex_date}`, actionKey = `${key}:${action.kind}`, row = lookup.get(key)
    ensure(row && !actions.has(actionKey) && ['split', 'cash_distribution'].includes(String(action.kind)) && number(action.value, true) && https(action.source_url), 'invalid/duplicate action evidence')
    ensure(row[action.kind === 'split' ? 'split_ratio' : 'dividend_cash'] === action.value, 'action value mismatch')
    actions.add(actionKey)
  }
  for (const [key, row] of lookup) ensure((row.split_ratio === 1 || actions.has(`${key}:split`)) && (row.dividend_cash === 0 || actions.has(`${key}:cash_distribution`)), 'missing action evidence')
  return data as unknown as PriceDataset
}
