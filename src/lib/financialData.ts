import type { FinancialDataset, FinancialRecord, SourceObservation } from '../types/financials'

const issuers = ['NVDA', 'MSFT', 'GOOGL', 'META']
const metrics = ['revenue', 'operating_cash_flow', 'cash_capex', 'free_cash_flow', 'data_center_revenue']
const datePattern = /^\d{4}-\d{2}-\d{2}$/
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const date = (value: unknown) => text(value) && datePattern.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
const timestamp = (value: unknown) => text(value) && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value))
const nullable = (value: unknown, check: (value: unknown) => boolean = text) => value === null || check(value)
const optional = (value: unknown, check: (value: unknown) => boolean = text) => value === undefined || nullable(value, check)

export function parseFinancialDataset(value: unknown): FinancialDataset {
  if (!object(value) || value.schema_version !== 1 || !text(value.dataset_version) || !date(value.as_of) || !timestamp(value.generated_at) || !Array.isArray(value.records) || !value.records.length || !Array.isArray(value.source_observations) || !Array.isArray(value.warnings) || !value.warnings.every(text) || !object(value.coverage) || !timestamp(value.last_successful_update)) throw new Error('Financial dataset is missing or has an unsupported format.')
  const ids = new Set<string>()
  for (const row of value.records) {
    if (!object(row) || typeof row.record_id !== 'string' || ids.has(row.record_id) || !issuers.includes(String(row.issuer)) || !metrics.includes(String(row.metric)) || row.currency !== 'USD' || row.scale !== 'raw_usd' || row.period_type !== 'quarter' || typeof row.period_end !== 'string' || !datePattern.test(row.period_end) || (row.value !== null && (typeof row.value !== 'number' || !Number.isSafeInteger(row.value))) || (row.value === null && typeof row.missing_reason !== 'string') || typeof row.source_url !== 'string' || !/^https:\/\/(www\.sec\.gov|data\.sec\.gov|investor\.nvidia\.com|s201\.q4cdn\.com)\//.test(row.source_url) || !['reported', 'calculated'].includes(String(row.provenance)) || !Array.isArray(row.component_ids)) throw new Error('Financial data failed its format or provenance check.')
    ids.add(row.record_id)
    if (!date(row.period_end) || !nullable(row.period_start, date) || !nullable(row.filed_at, date) || !Number.isInteger(row.fiscal_year) || !['Q1', 'Q2', 'Q3', 'Q4'].includes(String(row.fiscal_quarter)) || !nullable(row.source_tag) || !nullable(row.source_document) || !text(row.methodology_note) || !nullable(row.missing_reason) || !timestamp(row.retrieved_at) || !optional(row.manual_verified_at, timestamp) || !optional(row.published_at, date) || !optional(row.definition_version) || !optional(row.source_locator) || !optional(row.period_source_url, v => text(v) && /^https:\/\//.test(v)) || !row.component_ids.every(text)) throw new Error('Financial metadata failed its format or provenance check.')
  }
  for (const issuer of issuers) {
    const coverage = value.coverage[issuer]
    if (!object(coverage) || !date(coverage.from) || !date(coverage.through) || !Number.isInteger(coverage.quarters) || !text(coverage.capex_note) || !object(coverage.concepts) || !Object.values(coverage.concepts).every(tags => Array.isArray(tags) && tags.every(text)) || !value.records.some(row => row.issuer === issuer)) throw new Error(`Financial data for ${issuer} is unavailable.`)
  }
  const sourceIds = new Set<string>()
  for (const source of value.source_observations) {
    if (!object(source) || typeof source.record_id !== 'string' || source.unit !== 'USD' || typeof source.value !== 'number' || !Number.isSafeInteger(source.value) || !object(source.original) || source.original.val !== source.value || typeof source.period_start !== 'string' || typeof source.period_end !== 'string' || typeof source.source_url !== 'string' || !source.source_url.startsWith('https://www.sec.gov/Archives/')) throw new Error('Original financial source records are invalid.')
    if (sourceIds.has(source.record_id) || ids.has(source.record_id) || !text(source.source_tag) || !text(source.source_label) || !text(source.accession) || !text(source.form) || !date(source.filed_at) || !date(source.period_start) || !date(source.period_end) || !timestamp(source.retrieved_at) || !issuers.includes(String(source.issuer)) || !metrics.slice(0, 3).includes(String(source.metric)) || source.original.start !== source.period_start || source.original.end !== source.period_end) throw new Error('Original financial source metadata is invalid.')
    sourceIds.add(source.record_id)
  }
  const records = new Map(value.records.map(row => [row.record_id, row]))
  const definitions = new Set<string>()
  for (const row of value.records) {
    if (row.metric === 'data_center_revenue' && row.value !== null) {
      if (!text(row.definition_version) || !timestamp(row.manual_verified_at) || !text(row.source_locator) || !text(row.source_document) || !date(row.published_at)) throw new Error('Data Center disclosure metadata is invalid.')
      definitions.add(row.definition_version)
    }
    if (row.metric === 'free_cash_flow') {
      const parents: (Record<string, unknown> | undefined)[] = row.component_ids.map((id: string) => records.get(id))
      if (parents.length !== 2 || new Set(row.component_ids).size !== 2 || row.component_ids.includes(row.record_id) || parents.some(parent => !parent || parent.issuer !== row.issuer || parent.period_start !== row.period_start || parent.period_end !== row.period_end) || parents[0]?.metric !== 'operating_cash_flow' || parents[1]?.metric !== 'cash_capex') throw new Error('Financial FCF lineage is invalid.')
    } else if (row.metric !== 'data_center_revenue' && row.value !== null && (!row.component_ids.length || !row.component_ids.every((id: string) => sourceIds.has(id)))) throw new Error('Financial source lineage is invalid.')
  }
  if (definitions.size > 1) throw new Error('Incompatible Data Center definition versions.')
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
