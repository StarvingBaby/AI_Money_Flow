export type Issuer = 'NVDA' | 'MSFT' | 'GOOGL' | 'META'
export type FinancialMetric = 'revenue' | 'operating_cash_flow' | 'cash_capex' | 'free_cash_flow' | 'data_center_revenue'
export interface FinancialRecord {
  record_id: string
  issuer: Issuer
  metric: FinancialMetric
  value: number | null
  currency: 'USD'
  scale: 'raw_usd'
  period_start: string | null
  period_end: string
  period_type: 'quarter'
  fiscal_year: number
  fiscal_quarter: string
  filed_at: string | null
  source_url: string
  source_document: string | null
  source_tag: string | null
  provenance: 'reported' | 'calculated'
  component_ids: string[]
  methodology_note: string
  missing_reason: string | null
  retrieved_at: string
  manual_verified_at?: string | null
  period_source_url?: string | null
  published_at?: string | null
  definition_version?: string | null
  source_locator?: string | null
}
export interface SourceObservation {
  record_id: string
  value: number
  period_start: string
  period_end: string
  source_tag: string
  source_url: string
  filed_at: string
  accession: string
  original: { val: number; start: string; end: string }
}
export interface FinancialDataset {
  schema_version: 1
  dataset_version: string
  as_of: string
  last_successful_update: string
  generated_at: string
  warnings: string[]
  records: FinancialRecord[]
  source_observations: SourceObservation[]
  coverage: Record<Issuer, { from: string; through: string; quarters: number; concepts: Record<string, string[]>; capex_note: string }>
}
export type FinancialState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: FinancialDataset }
