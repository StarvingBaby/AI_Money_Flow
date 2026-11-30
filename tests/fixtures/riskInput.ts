// Isolated synthetic fixtures. These numbers are not market observations and
// must never be imported by src/ or copied to public/.
import { readFileSync } from 'node:fs'
import type { PriceDataset, RatesDataset } from '../../src/types/marketData'
export const riskTestNow = Date.parse('2025-03-08T12:00:00Z')
export function riskInput() {
  const prices = JSON.parse(readFileSync('tests/fixtures/market_prices.json', 'utf8')) as PriceDataset
  const sessions: string[] = []
  for (let time = Date.parse('2024-12-02'); time <= Date.parse('2025-03-07'); time += 86400000) if (![0,6].includes(new Date(time).getUTCDay())) sessions.push(new Date(time).toISOString().slice(0,10))
  prices.expected_sessions = sessions; prices.as_of = sessions.at(-1)!; prices.source.retrieved_at = '2025-03-08T12:00:00Z'; prices.adjustment.anchor_date = prices.as_of; prices.corporate_actions = []
  prices.observations = prices.tickers.flatMap((ticker, j) => {
    let value = 100
    return sessions.map((date, i) => {
      if (i) value *= 1 + ((i % (4+j)) - (3+j)/2) * (j + 1) * .002 + .0005*(j+1)
      return { ticker, session_date: date, currency: 'USD' as const, raw_close: value, adjusted_close: value, split_ratio: 1, dividend_cash: 0, missing_reason: null, source_id: prices.source.source_id }
    })
  })
  const rates = JSON.parse(readFileSync('public/data/rates.json', 'utf8')) as RatesDataset
  rates.requested_start = '2024-11-25'; rates.requested_end = '2025-03-08'; rates.generated_at = rates.last_successful_update = rates.source.retrieved_at = '2025-03-08T12:00:00Z'
  rates.source.download_url = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS3MO&cosd=2024-11-25&coed=2025-03-08'
  rates.dataset_version = 'synthetic-rates-test'; rates.observations = []
  for (let time = Date.parse(rates.requested_start); time <= Date.parse(rates.requested_end); time += 86400000) {
    const reported = ![0,6].includes(new Date(time).getUTCDay())
    rates.observations.push({ observation_date: new Date(time).toISOString().slice(0,10), yield_percent: reported ? 4 : null, original_value: reported ? '4.00' : null, status: reported ? 'reported' : 'no_observation', missing_reason: reported ? null : 'Synthetic missing date' })
  }
  rates.latest_observation_date = rates.observations.filter(r => r.yield_percent !== null).at(-1)!.observation_date
  return { prices, rates }
}
