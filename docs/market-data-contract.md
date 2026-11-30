# Market and rates contracts — version 1

Python: `scripts/market_contract.py`, `scripts/rates.py`. TypeScript: `src/types/marketData.ts`, price boundary `src/lib/marketData.ts`, and Phase 3B rates/analysis boundary `src/lib/riskData.ts`. The simulator accepts validated analysis, but production supplies no price dataset and remains unavailable. Python remains the authoritative rates publication/hash gate; the runtime boundary validates consumed rates metadata and quotes.

## Prices (proposed; no production ingestion)

`PriceDataset` contains:

| Field | Contract |
| --- | --- |
| Identity | `schema_version: 1`, `kind: equity_prices`, `purpose: reported` or `illustrative_fixture`, `dataset_version`, ISO `as_of`, exact tickers NVDA/SOXX/SPY |
| Calendar | `expected_sessions`: strictly ordered, unique dates from a separately verified exchange calendar, with `calendar_source_url`. Production requires >=3 years plus prior close. A numeric duration check alone does not prove adequate exchange-session coverage. |
| Source | Provider/source ID, credential-free HTTPS source URL, timestamp and attribution. Rights include status, dated evidence, and separate booleans for public display, downloadable JSON and derived-series redistribution. Verified agreement review is required outside the code. |
| Adjustment | Version, description, methodology URL, backward-adjustment anchor date, kind and dividend-reinvestment semantics. V1 accepts a documented split-and-dividend-adjusted **total-return proxy**, not an unqualified claim that every vendor implements identical reinvestment. |
| Observation | Ticker, exact session date, USD, nullable positive finite `raw_close` and `adjusted_close`, positive `split_ratio` (new shares / old shares; 1 when none), nonnegative `dividend_cash` (ex-date amount; 0 when none), missing reason and source ID. Prices are numerical decimal levels, not integer-dollar financial statements. |
| Actions | Ticker, ex-date, `split` or `cash_distribution`, value and evidence URL. Non-default actions require matching observation/evidence values; reject duplicates. Dividend per-share basis must be documented/reconciled to the provider's split convention. |

Require one observation per ticker/expected session, sorted ticker then date; a missing vendor quote is an explicit null with a reason, not an absent day or zero. Do not forward-fill equity prices or bridge missing sessions and call that a daily return. Source tokens are environment/Actions secrets; published source URLs cannot contain query credentials. The future adapter must audit calendar authority, actual coverage, event completeness, unexpected discontinuities, adjustment-factor revisions, and licensing before publication. These contract checks do not claim to validate an equity series that has not been acquired.

An adjusted level's changes support a total-return proxy; do not add dividends again to an already dividend-adjusted series. Phase 3B implements tested calculations without production ingestion. A future authorized adapter must independently reconcile real split/ETF distribution events before publishing prices; synthetic tests cannot establish provider accuracy. Refresh adjusted history coherently when its anchor changes, rather than appending a new-adjustment tail to old levels.

## Rates (implemented)

`RatesDataset` has `kind: risk_free_rates`, `series_id: DGS3MO`, a content-derived dataset version, requested dates, source/check/generated timestamps, latest usable observation date, source provenance, policy and observations. Each observation carries its calendar `observation_date`, nullable `yield_percent`, exact nullable `original_value`, `status` and missing reason. Source-level units are percent per annum on an investment basis, not a realized return or decimal daily rate. See [rates methodology](rates-methodology.md).

The content hash includes observations, range and policy, not retrieval timestamps. Python checks the complete calendar, metadata, original-to-normalized values, version and freshness before publication. There is no frontend rates fetch or calculated daily-rate field in published JSON. Phase 3B derives ephemeral daily rates only when price analysis is supplied; the source observations remain unchanged. See [Market Risk methodology](market-risk-methodology.md).

## Fixtures and tests

`tests/fixtures/rates.csv` and `tests/fixtures/market_prices.json` are invented, deliberately tiny cases. Their README documents missing markers, weekends, zero/negative yields, a fictional split and a fictional distribution. They reside outside `public/`, are not imported by runtime pages, and cannot pass production price validation as fixtures. Python and TypeScript test the same price JSON for shape, license rejection, gaps, units, adjustment policy, nonfinite/nonpositive prices and action lineage. Fixture-only acceptance is an explicit test option; it does not authorize production publication.
