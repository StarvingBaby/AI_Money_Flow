# Phase 2A financial data audit

Audit completed November 27, 2026 (America/New_York). Snapshot filing cutoff: **2026-11-26**. Four live SEC Company Facts downloads succeeded with an identified, rate-limited Python client. The earlier Phase 1 browser-tool access failures have been superseded by actual extraction.

## Actual coverage

| Issuer / series | First quarter end | Latest quarter end | Periods | Complete core quarters |
|---|---|---|---:|---:|
| NVDA consolidated | 2022-01-30 | 2026-07-26 | 19 | 16 |
| MSFT consolidated | 2021-12-31 | 2026-09-30 | 20 | 20 |
| Alphabet consolidated | 2021-12-31 | 2026-09-30 | 20 | 19 |
| META consolidated | 2021-12-31 | 2026-09-30 | 20 | 20 |
| NVDA Data Center | 2024-04-28 | 2026-10-25 | 11 verified | Not a consolidated core record |

The snapshot contains 336 financial records (including explicit nulls), 269 original SEC input observations, four independent reconciliation entries and five warnings. Initial JSON is approximately 547 KiB. `dataset_version` in the JSON identifies the exact snapshot; timestamps are UTC with offsets and are never inferred from the reference images.

## Actual XBRL mappings

All below use the `us-gaap` namespace and USD units.

| Issuer | Revenue | Operating cash flow | Cash CapEx |
|---|---|---|---|
| NVDA | `Revenues` | `NetCashProvidedByUsedInOperatingActivities` | `PaymentsToAcquireProductiveAssets` |
| MSFT | `RevenueFromContractWithCustomerExcludingAssessedTax` | `NetCashProvidedByUsedInOperatingActivities` | `PaymentsToAcquirePropertyPlantAndEquipment` |
| Alphabet | `RevenueFromContractWithCustomerExcludingAssessedTax` and `Revenues`, by actual duration/filing | `NetCashProvidedByUsedInOperatingActivities` | `PaymentsToAcquirePropertyPlantAndEquipment` |
| META | `RevenueFromContractWithCustomerExcludingAssessedTax` | `NetCashProvidedByUsedInOperatingActivities` | `PaymentsToAcquirePropertyPlantAndEquipment` |

Endpoints follow `https://data.sec.gov/api/xbrl/companyfacts/CIK<10-digit-CIK>.json`. CIKs: NVDA `0001045810`, MSFT `0000789019`, Alphabet `0001652044`, META `0001326801`. Original filing accession directories are retained for every selected SEC observation. Original raw fact dictionaries preserve dates, values, filing identifiers and frames.

NVIDIA's current cash-spending concept includes intangible purchases; it must not be represented as a narrow PPE measure. Its old `PaymentsToAcquirePropertyPlantAndEquipment` observations did not provide current-period coverage. Meta's headline CapEx includes financing principal and must not replace its narrow PPE measure in cross-company comparisons.

## Independent reconciliation

Amounts below are **USD millions**, independently read from official statement tables, then matched exactly to raw-USD normalized records. These checks are committed in `data/manual/reconciliations.json` and rerun before publication.

| Issuer / period end | Revenue | OCF | Cash CapEx | Independent evidence |
|---|---:|---:|---:|---|
| NVDA / 2025-04-27 | 44,062 | 27,414 | 1,227 | [Official earnings release](https://investor.nvidia.com/news/press-release-details/2025/NVIDIA-Announces-Financial-Results-for-First-Quarter-Fiscal-2026/default.aspx), income/cash-flow tables |
| MSFT / 2025-03-31 | 70,066 | 37,044 | 16,745 | [Cash-flow table](https://www.microsoft.com/en-us/investor/earnings/fy-2025-q3/cash-flows), three-month column; [income table](https://www.microsoft.com/en-us/investor/earnings/fy-2025-q3/income-statements) |
| Alphabet / 2025-03-31 | 90,234 | 36,150 | 17,197 | [Original 10-Q](https://www.sec.gov/Archives/edgar/data/1652044/000165204425000043/goog-20250331.htm), income/cash-flow tables |
| META / 2025-03-31 | 42,314 | 24,026 | 12,941 | [Official earnings release](https://investor.atmeta.com/investor-news/press-release-details/2025/Meta-Reports-First-Quarter-2025-Results/default.aspx), income/cash-flow tables |

This meets Phase 2A's one-period-per-company requirement. The broader PRD's two-period-per-company release audit remains a later acceptance gate.

## NVIDIA Data Center fallback

The [official Q3 FY2027 quarterly revenue table](https://s201.q4cdn.com/141608511/files/doc_financials/2027/Q327/Rev-by-Mkt-Qtrly-Trend-Q327.pdf), page 1, Data Center row, supplies eleven verified entries from FY2025 Q1 through FY2027 Q3. The table notes a FY2027 presentation change and recast comparable periods. These reported recast totals are retained with that definition version; no Compute & Networking values are substituted.

Exact fiscal dates are matched to SEC consolidated quarter dates where available. The newest interval is supported by the [official latest-quarter release](https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/), reporting the quarter ended October 25, 2026; the prior end is July 26. Both numeric-source and period-source URLs are retained. The text table was inspected; the web PDF screenshot renderer could not retrieve this PDF. No automated PDF extraction is claimed. The source-cited manual CSV is the documented fallback and requires a maintainer check for new quarters.

## Known gaps and limits

- NVDA cash CapEx is unavailable for quarter ends 2022-05-01, 2022-07-31 and 2022-10-30 under the verified current concept/cumulative chain. Related FCF is also null. Do not substitute zero or the whole nine-month value.
- Alphabet revenue for 2023-12-31 is null because the latest annual observation uses a different concept from the available prior YTD. The strict same-concept derivation rejects that combination. Its CapEx/revenue ratio is unavailable for that quarter; OCF, CapEx and FCF are unaffected.
- The fetched NVIDIA consolidated data ends July 26, 2026, while the manual Data Center disclosure ends October 25, 2026. The page exposes this timing difference. No newer consolidated statement is synthesized from IR in this SEC-focused phase.
- Data Center has 11 verified quarters rather than the desired 3–5 years. Earlier disclosures are not yet manually verified and remain null. Do not extrapolate.
- Historical SEC values use latest available comparative filings. Restatement ambiguity is rejected or flagged; this is not a point-in-time trading backtest.
- An initial versioned snapshot is supplied and the pipeline is reproducible; no scheduled workflow or public deployment is configured in Phase 2A.
- Market-data licensing, FRED data, and Outlook baseline/model integration remain deferred.

## Verification commands

`python -m unittest discover -s tests/python -v`, `python -m scripts.validate_data`, `npm test`, `npm run lint`, `npm run build`, and `npm run test:browser`. The implementation plan records final check counts. Failure tests cover malformed/duplicate data, missing periods, wrong units, stale sources and preservation of previous valid bytes. Browser checks cover actual Capital Flow JSON, source evidence, ratios, error handling and the preserved mobile/tablet/desktop layouts.

Final result: 17 Python tests, 19 frontend tests and 12 Chrome checks pass; validation, build/typecheck and lint pass. Offline reproduction matches the published financial snapshot except its generation timestamp. Dataset version: `c1357aa147de243a`.
