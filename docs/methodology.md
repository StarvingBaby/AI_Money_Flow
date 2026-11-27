# Financial-statement methodology — Phase 2A

## Scope and evidence

Only Capital Flow consumes real data. Required consolidated fields come from SEC Company Facts, not screenshots, chart previews or third-party financial aggregators. `scripts/config/issuers.json` records per-issuer concept choices; actual concepts used are exported in `coverage` and each financial record. All monetary inputs are integer raw USD. Display charts divide amounts by one billion; tables preserve exact USD.

NVIDIA Data Center revenue is an official market-platform disclosure, not its broader Compute & Networking reportable segment. A checked-in, manually verified CSV captures the official FY2027 recast revenue table. Its values are reported in USD millions and converted exactly to raw USD. Earlier unverified quarters are null; the line never connects across missing values. Manual dates come from SEC fiscal periods or the official latest-quarter release. Publication dates enforce the requested as-of cutoff.

## Standalone quarters

Company Facts `fy`/`fp` describe the filing and can accompany prior-year comparative observations. They are not used as unconditional observation dates. The normalizer identifies actual cumulative OCF fiscal-year starts and end dates, checks duration bands for Q1/H1/9M/FY, and matches exact standalone revenue/cash-flow contexts where available. Quarter dates are exact, including NVIDIA's 52/53-week calendar.

Prefer a reported 70–110-day standalone duration. Otherwise:

```text
Q1 = first cumulative quarter
Q2 = half-year YTD − Q1 YTD
Q3 = nine-month YTD − half-year YTD
Q4 = full fiscal year − nine-month YTD
```

Subtracted inputs must have the same fiscal-year start and XBRL concept. The resulting interval must be one quarter. Choose the latest filed observation for each duration, using the configured concept order only to break same-date alias ties. Duplicate frames for the same economic fact are deduplicated; conflicting latest values fail validation. A later revised preceding YTD value cannot be subtracted from an older current cumulative basis unless an unchanged value establishes compatibility. An unavailable compatible chain produces null with an explicit reason. This deliberately leaves Alphabet's 2023 Q4 revenue unavailable where the latest annual tag differs from the preceding cumulative tag.

Cross-filing differencing is an accounting normalization, not a claim that both values appeared in the same filing. Original values, periods, accession, form, filing date, tag, label and retrieval timestamp are preserved in `source_observations`; `component_ids` expose each derivation. Historical data reflect latest available filing values, not a point-in-time investment backtest.

## Cash spending and FCF

MSFT, Alphabet and Meta: cash PPE purchase outflows, represented as positive spending amounts. Exclude financing lease principal, noncash right-of-use additions, and unpaid equipment. Do not mix these with issuer headline CapEx.

NVIDIA exception: recent Company Facts use `PaymentsToAcquireProductiveAssets`, corresponding to purchases of PPE **and intangible assets**. Narrow recent cash PPE is not separately available through the selected endpoint. This is disclosed on its cash-conversion view and dataset metadata. Missing early observations stay null.

```text
Project FCF = standalone OCF − standalone cash CapEx
CapEx intensity (%) = cash CapEx / revenue × 100
Cash coverage (x) = OCF / cash CapEx
```

All inputs must have matching issuer, exact dates and currency. Invalid/zero denominators yield unavailable. Negative OCF/FCF is legitimate. Ratios are calculated financial-statement descriptions, not investment forecasts. NVIDIA and Meta company-defined FCF also deduct separate principal payments and therefore differ from this project simplification.

## Chart interpretation

Hyperscaler quarters align on actual matching calendar-end dates; Microsoft fiscal labels remain available in the evidence table. Stacked areas show only the selected MSFT/Alphabet/Meta cash PPE series. NVIDIA is drawn separately on its own fiscal dates, without interpolation or implied causal linkage. Its Data Center disclosures can be newer than consolidated Company Facts; as-of dates are distinct. Period controls show up to the last 4/12/20 reported quarters, not promised daily or calendar-year observation coverage.

## Quality and publication

The release gate checks unique issuer/metric/period keys, complete metric records (including explicit missing values), declared coverage, sequential fiscal quarters, gap/overlap-free dates, units, integer amounts, lineage, source durations, FCF arithmetic and independent reconciliations. At least 12 complete quarters per issuer are required. Missing raw observations may be represented only with reasons; an absent whole quarter or an unacknowledged gap fails.

Sources and retrieval metadata must remain fresh within 72 hours for new publication; an explicitly archived validation can waive this age gate without changing timestamps. Reporting periods older than 150 days produce warnings rather than automatically inventing a newer observation. The browser independently flags overdue source checks.

Candidates are serialized to a sibling temporary file only after validation, then atomically replace the single `financials.json` snapshot. Schema version and content-derived dataset version travel with the same file, preventing a metadata/data mismatch. Failed ingestion or validation preserves the previous published bytes. SEC contact information stays in process configuration and is not exported.

No Market Risk or Outlook dataset/model, automated refresh schedule, backend, database, authentication or production deployment is introduced in Phase 2A.

## Phase 3A Outlook extension

The later, separately authorized Outlook model reads these same historical records without changing them. See [Outlook methodology](outlook-methodology.md) for four-quarter TTM validation, the TTM/4 run-rate starting point, annual-to-quarterly growth and discount conversion, quarter-end cash-flow PV and sensitivity. The owner's Phase 3A request supersedes the earlier PRD's single year-end cash-flow approximation. Historical source/CapEx limitations above remain applicable; newer Data Center figures are excluded from the consolidated baseline. The model's four-quarter FCF PV is not enterprise value or equity value.
