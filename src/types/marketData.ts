// Static-source contracts. Phase 3B calculations accept validated inputs;
// production equity ingestion and redistribution remain unauthorized.
export type MarketTicker = 'NVDA' | 'SOXX' | 'SPY'
export interface DataRights {
  status: 'unverified' | 'verified' | 'fixture_only'
  evidence_url: string
  reviewed_at: string
  public_display: boolean
  downloadable_json: boolean
  derived_series: boolean
}
export interface MarketSource {
  source_id: string
  provider: string
  source_url: string
  retrieved_at: string
  attribution: string
  rights: DataRights
}
export interface AdjustmentPolicy {
  version: string
  kind: 'split_and_dividend_adjusted' | 'split_only' | 'unadjusted'
  methodology_url: string
  description: string
  anchor_date: string
  dividend_reinvestment: 'provider_adjusted_proxy' | 'none' | 'unknown'
}
export interface PriceObservation {
  ticker: MarketTicker
  session_date: string
  currency: 'USD'
  raw_close: number | null
  adjusted_close: number | null
  split_ratio: number
  dividend_cash: number
  missing_reason: string | null
  source_id: string
}
export interface CorporateAction {
  ticker: MarketTicker
  ex_date: string
  kind: 'split' | 'cash_distribution'
  value: number
  source_url: string
}
export interface PriceDataset {
  schema_version: 1
  kind: 'equity_prices'
  purpose: 'reported' | 'illustrative_fixture'
  dataset_version: string
  as_of: string
  tickers: MarketTicker[]
  calendar_source_url: string
  expected_sessions: string[]
  source: MarketSource
  adjustment: AdjustmentPolicy
  observations: PriceObservation[]
  corporate_actions: CorporateAction[]
}
export interface RateObservation {
  observation_date: string
  yield_percent: number | null
  original_value: string | null
  status: 'reported' | 'source_missing' | 'no_observation'
  missing_reason: string | null
}
export interface RatesDataset {
  schema_version: 1
  kind: 'risk_free_rates'
  series_id: 'DGS3MO'
  dataset_version: string
  requested_start: string
  requested_end: string
  generated_at: string
  last_successful_update: string
  latest_observation_date: string
  source: {
    provider: 'FRED'; source_url: string; download_url: string; agency: string; release: string
    unit: 'percent_per_annum'; basis: 'investment_basis'; frequency: 'daily'
    seasonal_adjustment: 'not_seasonally_adjusted'; transport: 'csv' | 'api'
    retrieved_at: string; raw_sha256: string; rights: 'public_domain_citation_requested'
    license_url: string; attribution: string
  }
  policy: {
    version: string; daily_conversion: string; conversion_status: 'documented_only_not_calculated'
    sessions_per_year: 252; alignment: 'latest_nonmissing_observation_strictly_before_return_date'
    max_observation_age_calendar_days: 7; vintage: 'latest_revised_history_not_point_in_time'
  }
  observations: RateObservation[]
}
