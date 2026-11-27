import type { FinancialDataset, FinancialRecord, SourceObservation } from '../types/financials'

const issuers = ['NVDA', 'MSFT', 'GOOGL', 'META']
const metrics = ['revenue', 'operating_cash_flow', 'cash_capex', 'free_cash_flow', 'data_center_revenue']
const datePattern = /^\d{4}-\d{2}-\d{2}$/
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export function parseFinancialDataset(value: unknown): FinancialDataset {
  if (!object(value) || value.schema_version !== 1 || typeof value.dataset_version !== 'string' || !Array.isArray(value.records) || !value.records.length || !Array.isArray(value.source_observations) || !Array.isArray(value.warnings) || !value.warnings.every(v => typeof v === 'string') || !object(value.coverage) || typeof value.last_successful_update !== 'string' || !Number.isFinite(Date.parse(value.last_successful_update))) throw new Error('Financial dataset is missing or has an unsupported format.')
  const ids = new Set<string>()
  for (const row of value.records) {
    if (!object(row) || typeof row.record_id !== 'string' || ids.has(row.record_id) || !issuers.includes(String(row.issuer)) || !metrics.includes(String(row.metric)) || row.currency !== 'USD' || row.scale !== 'raw_usd' || row.period_type !== 'quarter' || typeof row.period_end !== 'string' || !datePattern.test(row.period_end) || (row.value !== null && (typeof row.value !== 'number' || !Number.isSafeInteger(row.value))) || (row.value === null && typeof row.missing_reason !== 'string') || typeof row.source_url !== 'string' || !/^https:\/\/(www\.sec\.gov|data\.sec\.gov|investor\.nvidia\.com|s201\.q4cdn\.com)\//.test(row.source_url) || !['reported', 'calculated'].includes(String(row.provenance)) || !Array.isArray(row.component_ids)) throw new Error('Financial data failed its format or provenance check.')
    ids.add(row.record_id)
  }
  for (const issuer of issuers) {
    const coverage = value.coverage[issuer]
    if (!object(coverage) || typeof coverage.from !== 'string' || typeof coverage.through !== 'string' || typeof coverage.quarters !== 'number' || typeof coverage.capex_note !== 'string' || !value.records.some(row => row.issuer === issuer)) throw new Error(`Financial data for ${issuer} is unavailable.`)
  }
  for (const source of value.source_observations) {
    if (!object(source) || typeof source.record_id !== 'string' || source.unit !== 'USD' || typeof source.value !== 'number' || !Number.isSafeInteger(source.value) || !object(source.original) || source.original.val !== source.value || typeof source.period_start !== 'string' || typeof source.period_end !== 'string' || typeof source.source_url !== 'string' || !source.source_url.startsWith('https://www.sec.gov/Archives/')) throw new Error('Original financial source records are invalid.')
  }
  return value as unknown as FinancialDataset
}

export function sourceInputs(record: FinancialRecord, data: FinancialDataset): SourceObservation[] {
  const records = new Map(data.records.map(r => [r.record_id, r]))
  const sources = new Map(data.source_observations.map(r => [r.record_id, r]))
  const found = new Map<string, SourceObservation>()
  const visit = (row: FinancialRecord, seen: Set<string>) => {
    if (seen.has(row.record_id)) return
    seen.add(row.record_id)
    for (const id of row.component_ids) {
      const source = sources.get(id)
      if (source) found.set(id, source)
      const parent = records.get(id)
      if (parent) visit(parent, seen)
    }
  }
  visit(record, new Set())
  return [...found.values()]
}

export function formatUsd(value: number | null) {
  return value === null ? 'N/A' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
}

export function datasetIsStale(timestamp: string, now = Date.now()) {
  return now - Date.parse(timestamp) > 72 * 60 * 60 * 1000
}

// Accounting ratios only; no market-risk or forecast model is connected.
export function matchedRatio(numerator?: FinancialRecord, denominator?: FinancialRecord, scale = 1): number | null {
  if (!numerator || !denominator || numerator.value === null || denominator.value === null || denominator.value <= 0 || numerator.issuer !== denominator.issuer || numerator.period_start !== denominator.period_start || numerator.period_end !== denominator.period_end || numerator.currency !== denominator.currency) return null
  return numerator.value / denominator.value * scale
}
