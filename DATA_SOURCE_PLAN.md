# AI Money Flow — Data Source Plan

Planning date: November 26, 2026. Updated November 28, 2026 after Phase 3B. **SEC/Capital Flow, DGS3MO, Outlook and the tested Market Risk engine are implemented. Production equity prices and published Market Risk results remain blocked on verified authorization.** Historical planning sections retain candidate policies; actual implementation records supersede historical status statements. Reference-image numbers are excluded entirely.

## Phase 2A actual source record

Four SEC Company Facts responses were fetched successfully with a maintainer-configured contact-bearing User-Agent; no email is exported or committed. Dataset: `public/data/financials.json`, schema version 1, content-derived dataset version, single-file atomic publication after validation. Each normalized value retains original observations and calculation component IDs; failed ingestion/validation leaves the previous file unchanged.

| Issuer | Actual revenue concept | Actual OCF concept | Actual cash-spending concept | Quarter ends |
|---|---|---|---|---|
| NVDA | `us-gaap:Revenues` | `us-gaap:NetCashProvidedByUsedInOperatingActivities` | `us-gaap:PaymentsToAcquireProductiveAssets` | 19: 2022-01-30 to 2026-07-26 |
| MSFT | `us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax` | Same OCF concept | `us-gaap:PaymentsToAcquirePropertyPlantAndEquipment` | 20: 2021-12-31 to 2026-09-30 |
| Alphabet | `us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax` and `us-gaap:Revenues`, preserving actual tag per input | Same OCF concept | Same PPE concept | 20: 2021-12-31 to 2026-09-30 |
| META | `us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax` | Same OCF concept | Same PPE concept | 20: 2021-12-31 to 2026-09-30 |

NVIDIA's productive-assets concept includes intangible purchases, a disclosed exception to cash-PPE comparability. Cash CapEx/FCF is null for its quarter ends 2022-05-01, 2022-07-31 and 2022-10-30 because the required cumulative chain is unavailable. Alphabet revenue is null for 2023-12-31 because the latest annual and preceding YTD concepts differ; the normalizer refuses that splice. Other required records remain present.

NVIDIA Data Center: eleven source-cited manual entries, quarter ends 2024-04-28 to 2026-10-25, from the [official Q3 FY2027 revenue table](https://s201.q4cdn.com/141608511/files/doc_financials/2027/Q327/Rev-by-Mkt-Qtrly-Trend-Q327.pdf). Recast definition, original USD-million values, exact dates, date-evidence links, publication and verification dates are retained in `data/manual/nvidia_data_center.csv`. Older unverified quarters remain null. The newest Data Center period is later than this Company Facts consolidated snapshot; the UI discloses that distinction. This is not automated PDF extraction.

Independent original-document checks cover revenue, OCF and cash CapEx for one period per company; see `data/manual/reconciliations.json` and `docs/data_audit.md`. The earlier two-quarter release audit remains future work. Refresh is currently a manual CLI operation with explicit offline reproduction; scheduling is deferred. New publication requires source checks within 72 hours; archived validation has an explicit age waiver that never updates timestamps. Financial period age over 150 days warns separately.

Phase 2A uses dependency-free Python with exact integer USD and unittest because this machine's MinGW Python has no compatible pandas/NumPy wheels. The later statistical stack is unchanged in intent. No market/rates/Outlook dataset, backend, database or deployment has been added.

## 1. Feasibility findings

| Data family | Feasibility / recommended source | Limit or publication gate |
|---|---|---|
| Consolidated quarterly statements | High, conditional on issuer mapping audit: SEC companyfacts + submissions + original 10-Q/10-K | Repeated facts, cumulative cash flows, custom tags and restatements need normalization |
| NVIDIA Data Center revenue | Feasible through official earnings releases/filings; manual source-cited quarterly CSV is acceptable fallback | Not interchangeable with reportable Compute & Networking segment; disclosure definitions may change |
| Short Treasury proxy | High: FRED DGS3MO with documented approximation | Yield is not a realized investment return; holiday/release alignment and rights metadata required |
| NVDA/SOXX/SPY adjusted daily history | Technically feasible; public redistribution unresolved | Paid API access or free educational use does not automatically authorize public JSON and derived price paths |
| Outlook | Feasible once four valid NVIDIA quarters exist | Assumptions are illustrative; no stock price or equity valuation implied |

SEC provides unauthenticated JSON submissions/companyfacts APIs; companyfacts covers standardized taxonomy concepts applying to the reporting entity. Do not assume it supplies dimensional/custom segment facts. Use original filing evidence for gaps. Server-side ingestion fits the static architecture; SEC does not support browser CORS. See [SEC API documentation](https://www.sec.gov/search-filings/edgar-application-programming-interfaces).

Use a descriptive SEC User-Agent with maintainer contact, local caching, retries/backoff and conservative <=2 requests/second, below the SEC's published ceiling. Do not bypass blocking or hammer endpoints. See [SEC developer resources](https://www.sec.gov/about/developer-resources) and [webmaster FAQ](https://www.sec.gov/about/webmaster-frequently-asked-questions).

## 2. Required financial fields and source mappings

Store monetary values as raw USD, not billions. Display scale is a frontend concern. Target 20 verified standalone fiscal quarters, with a minimum useful baseline of 12; retain an additional prior-year quarter where needed for growth. Coverage may differ by metric and must be explicit.

### Issuers and candidate endpoints

| Issuer key | Candidate CIK | Companyfacts endpoint | Fiscal treatment to verify |
|---|---|---|---|
| NVDA | 0001045810 | `https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json` | 52/53-week fiscal calendar; use exact dates |
| MSFT | 0000789019 | `https://data.sec.gov/api/xbrl/companyfacts/CIK0000789019.json` | June fiscal year-end; calendar quarter is not fiscal quarter |
| GOOGL | 0001652044 | `https://data.sec.gov/api/xbrl/companyfacts/CIK0001652044.json` | Alphabet consolidated issuer; December year-end |
| META | 0001326801 | `https://data.sec.gov/api/xbrl/companyfacts/CIK0001326801.json` | December year-end; retain historic issuer-name continuity |

Resolve identities against submissions `https://data.sec.gov/submissions/CIK<10-digit-CIK>.json`; preserve accession and original document links. These CIKs and fiscal conventions are proposed mappings to validate against issuer records, not a completed extraction audit.

| Canonical field | Required issuers | Candidate `us-gaap` concept / official evidence | Normalization |
|---|---|---|---|
| `revenue` | All four | `RevenueFromContractWithCustomerExcludingAssessedTax`, `Revenues`, or verified issuer-specific alternative | Consolidated net revenue; standalone quarter; USD |
| `operating_cash_flow` | All four | `NetCashProvidedByUsedInOperatingActivities` | Preserve signed cash flow; convert YTD to quarter |
| `cash_capex` | All four | `PaymentsToAcquirePropertyPlantAndEquipment`, or exact verified cash PPE-purchases disclosure | Positive outflow convention; YTD to quarter; exclusions documented |
| `data_center_revenue` | NVDA | Official Data Center market-platform disclosure, not an assumed standard taxonomy tag | Exact quarter, table label, scale and definition; avoid substituting broader segment revenue |
| `net_income`, `gross_profit` | Optional, all four | `NetIncomeLoss`, `GrossProfit` where semantically comparable | Not required for V1; do not block on missing optional fields |

Each issuer needs a checked mapping entry: concept namespace/tag, unit, valid periods, sign rule, scope, evidence URL, reviewer note and fallback. Never select the first vaguely matching tag. Standard cash PPE excludes finance-lease principal, noncash lease additions and unpaid equipment unless the disclosure explicitly includes them; do not add these inconsistently across issuers.

Useful official evidence already located:

- [Microsoft FY26 Q1 cash flows](https://www.microsoft.com/en-us/investor/earnings/fy-2026-q1/cash-flows) explicitly identifies the PPE-purchases concept beside “Additions to property and equipment.” This supports the candidate mapping, not validation of the entire historical series.
- [Alphabet investor FAQs](https://abc.xyz/investor/faqs-and-general-information/) describe property/equipment across technical infrastructure and other assets. Total cash PPE purchases are not exclusively AI investment.
- [Meta Q2 2025 results](https://investor.atmeta.com/investor-news/press-release-details/2025/Meta-Reports-Second-Quarter-2025-Results/default.aspx) describe headline CapEx including finance-lease principal. Cross-company charts must use the narrower cash-PPE definition with a caveat, rather than silently mixing headline measures.
- [NVIDIA fiscal 2027 Q1 results](https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-First-Quarter-Fiscal-2027/) discuss compute/networking submarkets and changed presentation. Audit continuity of the historical Data Center series before combining disclosures. If only compatible components are available, label their sum calculated and retain component lineage.

### Accounting and alignment policy

1. Retain source start/end, filing date, form, accession, units, original value and duration. SEC `fy`/`fp` metadata alone does not identify a comparative observation's true fiscal period; validate from dates and filing context. Do not rely on `frame` as a universal quarter mapping.
2. Prefer direct standalone reported quarters when valid. For cumulative cash flows use Q1=Q1 YTD, Q2=H1-Q1, Q3=9M-H1, Q4=FY-9M. Inputs must share fiscal-year start, currency, consolidated scope and compatible restatement basis. Derived quarters are `calculated`, retaining both input IDs.
3. Select the latest authoritative filed value for a period with an audit trail of superseded values; do not difference restated and original cumulative series. Ambiguity yields null/review-needed rather than arbitrary selection. Preserve filing dates so the site does not imply a point-in-time trading backtest.
4. Check quarter lengths, including 52/53-week years, without forcing 90-day windows. Verify Q4 and TTM intervals have no gaps/overlap. TTM revenue is four consecutive standalone quarters ending on the newest complete valid quarter.
5. Aggregate MSFT, Alphabet and Meta only for matching calendar quarter-end dates with verified quarter durations. If a selected issuer is missing, the aggregate is unavailable; do not silently shrink it. Label the selected-company cash-CapEx proxy, not industry or GPU spend.
6. Plot NVIDIA on actual fiscal dates alongside the proxy. If a later comparison uses calendar buckets, expose a mapping table and day offsets; never interpolate reported revenue. Optional lag/YoY comparisons require valid matched pairs and explicit timing limitations.
7. CapEx/revenue and OCF/CapEx require identical issuer/period/currency; zero/invalid denominator yields unavailable. FCF=OCF-cash CapEx is a calculated simplification, potentially different from company-defined FCF. Negative OCF/FCF is valid and must not be erased.

NVIDIA fallback CSV must include period dates, label, units, amount, disclosure URL, table locator, verification date and definition note. Review it when new releases are detected; automated sources continue refreshing and UI shows the separate manually verified date. This fallback is not permission to describe the segment series as automatically extracted.

## 3. Market-data candidates and licensing gate

Required: daily observations for NVDA, SOXX and SPY; target >=3 years plus the prior close; consistent close/adjusted-close semantics, currency, exchange-session date, splits and distributions. The broadest period selector means the common validated available window, not each asset's unrelated maximum history.

| Candidate | Technical evidence | Decision |
|---|---|---|
| Institutionally licensed source | Ask whether university entitlements permit a public static website, exportable JSON and derived wealth/statistics, and whether credentials work in Actions | Preferred first inquiry; university access alone is not public redistribution permission |
| Tiingo EOD | API exists; [developer redistribution documentation](https://www.tiingo.com/documentation/appendix/developers) calls for a redistribution license when visitors do not use their own accounts | Conditional candidate; confirm instrument coverage, history, adjustment methodology, retention and explicit site/JSON rights in writing |
| Alpha Vantage Daily Adjusted | [Official API documentation](https://www.alphavantage.co/documentation/) describes adjusted close plus split/dividend events and marks Daily Adjusted premium | Conditional candidate; verify plan limits and public redistribution rights against [terms](https://www.alphavantage.co/terms_of_service/); no presumption that an educational site is covered |
| Yahoo/yfinance or unlicensed CSV mirror | No public-display entitlement established in this review | Not a production fallback; local research only if applicable terms permit |

No price quotes, budget commitment, plan selection or permission claim is made here. Save the provider's applicable terms/date, allowed fields, attribution, redistribution of raw and derived data, history/retention restrictions and any written permission in `docs/data_audit.md` before ingestion. Public GitHub Pages JSON is downloadable; a chart-only license may be insufficient. Normalized wealth paths may still be redistributable/substitute data, so transforming prices does not remove the gate.

Adapter interface: fetch daily history for ticker/start/end and return raw close if available, adjusted close if permitted, distribution/split events, source identifiers and documented adjustment policy. Capability metadata must distinguish split-only from split-and-dividend adjustment. If validated total-return semantics cannot be established, withhold total-return charts; propose a clearly labeled price-return alternative for owner approval rather than silently changing the PRD.

Reconcile a documented split and ETF distribution against official issuer/fund event evidence. Reject duplicate sessions, nonpositive adjusted levels, nonfinite values, unexplained discontinuities, missing assets and adjustment-policy changes. Provider revisions require recomputing affected history. Keep only permitted values in public snapshots; never commit tokens or restricted raw responses.

## 4. Rates and quantitative conventions

Use [FRED DGS3MO](https://fred.stlouisfed.org/series/DGS3MO): daily, percent per annum, 3-month constant-maturity Treasury market yield quoted on an investment basis. It is a proxy yield, not a directly investable total-return series. Do not use a bank-discount-rate conversion as though this series were a discounted T-bill price.

Candidate API: `https://api.stlouisfed.org/fred/series/observations?series_id=DGS3MO&file_type=json` with authentication configured server-side according to the current [FRED API documentation](https://fred.stlouisfed.org/docs/api/fred/). Store `FRED_API_KEY` as an Actions secret if required. Record series/release metadata and check series-specific attribution/reuse conditions under [FRED terms](https://fred.stlouisfed.org/legal/); do not assume all FRED series have identical rights.

Proposed educational approximation: `rf_daily = (1 + yield_percent/100)^(1/252) - 1`. Treating the quoted investment-basis yield as an effective annual yield is an explicit simplification, not exact Treasury pricing. For daily excess returns ending on date t, use the most recent observation dated before t (conservative one-session availability lag). Limited backward-as-of carry handles holidays; never backfill from the future. Maximum observation age: seven calendar days, after which Sharpe is unavailable. This policy avoids same-day publication assumptions but is not a historical-vintage backtest.

Align all three valid price levels on common sessions before computing shared-window returns. Unexpected missing equity sessions trigger review; do not bridge a missing session and label a multiday return daily. Do not forward-fill equities. Retain the prior close to establish the first return inside a chosen window. Require >=20 daily observations for displayed risk statistics; disclose actual start/end and observation count. Hide 1Y/3Y selectors until complete history supports them.

Use simple daily returns for sample covariance/volatility/beta (`ddof=1`), annualized covariance `252 * daily covariance`, and mean proxy `252 * mean(daily return)`. Log returns support course explanations, not a mixed covariance convention. Sharpe=`252 * mean(r-rf_daily) / (sample_std(r)*sqrt(252))`; portfolio Sharpe uses the identical aligned rf vector. A fixed illustrative rate must never silently replace missing rates. Compute cumulative wealth through compounding; distinguish arithmetic mean and realized CAGR. Report zero variance, inadequate samples and invalid ratios as unavailable, never Infinity or zero by default.

## 5. Canonical records and publication contract

Keep all PRD FinancialRecord fields: issuer, metric, nullable value, USD/raw_usd, period_start/end, period_type, fiscal_year/quarter, filed_at, source_url/document/tag, provenance, methodology_note and retrieved_at. Add stable `record_id`, accession/form, `missing_reason`, definition version and component record IDs for derived values. Preserve original reported scale/value in audit evidence; parsing must convert explicitly.

| Record | Additional required fields |
|---|---|
| Segment/market disclosure | Original Data Center label, definition version, exact dates, raw USD revenue, source table locator, manually verified timestamp if applicable |
| Price | Ticker/session date, currency, permitted adjusted level, adjustment semantics/version, source/event references and retrieval timestamp |
| Rate | Observation date, series ID, raw yield/unit/basis, availability alignment, effective source date and calculated daily rate |
| Derived metric | Name/value/unit, formula version, complete component IDs, calculation timestamp and unavailable reason |
| Outlook baseline | TTM total, four component-quarter IDs, latest baseline period end and calculation provenance |
| Scenario | Preset/version, growth/margin/discount assumptions and explicit illustrative provenance; runtime user inputs stay local |
| Manifest | Schema version, coherent dataset version, file hashes, source/license references, per-series coverage/as-of, last attempt/success, warnings and manual verification dates |

JSON cannot contain NaN/Infinity. Missing means null plus reason, not zero. Financial facts, source status, computed quantities and assumptions must remain distinct. A successful poll with no new observation updates checked/success timestamps, not the source's as-of date. Consumers validate schema and show recoverable loading/error/missing/stale states.

## 6. Refresh, validation and recovery

| Family | Proposed frequency | Validation/publication rule |
|---|---|---|
| SEC financials | Daily filing checks; retrieve/normalize when new or changed; periodic historical revision scan | Core metrics reconcile; rejected candidate leaves prior good version intact |
| NVIDIA disclosure | Daily release check; quarterly extraction or explicit manual verification | Definition/period/table validation; separate manual freshness |
| Licensed prices | Daily after U.S. close with provider lag; bounded overlap refetch and periodic full adjustment revision check | All assets align; corporate actions and public rights validated |
| FRED | Daily; refetch recent overlap for revisions | Quoted yield parsed; missing markers handled; no future fill |
| Derived metrics | On accepted input or formula change | Shared-fixture tests and invariants pass |
| Scenario output | Immediately in browser | Finite bounded inputs and deterministic reset; no API calls |

Do not require new observations on weekends/holidays. Show per-source age and warnings rather than presenting a single fresh timestamp as proof all data are fresh. Mark checked-series warnings when no successful check has occurred for >72 hours; review financial/segment period age >150 days as a warning, not proof of corruption. Price/rate availability uses expected sessions and actual provider lag.

Before release, manually reconcile at least two quarters of OCF/cash PPE for every issuer, including a derived quarter where possible, and NVIDIA Data Center disclosures for matching audited quarters. Keep official displayed scale and rounding tolerance in reconciliation evidence; exact raw-unit facts should match when available. Check unique issuer/metric/period/definition, valid USD units, fiscal continuity, derivation lineage, latest filing selection and transparent restatements. Add fixtures for cumulative cash flow, Q4, tag changes, incompatible restatements, missing denominators and stale rates.

Refresh candidates are staged as one coherent dataset version; validation is all-or-nothing for the release. Capture failure details privately in Actions logs without secrets; preserve last successful datasets and site. Publish source-status metadata only through a validated build and retain the old success timestamp on failure. The first release cannot pass with an empty “last known good” dataset. Test network failure, malformed data, missing ticker, invalid license capability, and frontend missing-file recovery before launch.

## 7. Outstanding evidence and recommended next steps

1. Owner approves Phase 1; its early audit checks actual issuer facts and Data Center continuity before polished charts.
2. Owner identifies institutional licensing options and acceptable budget; obtain terms covering static downloads and derived displays. Do not purchase or contact a provider without authorization.
3. During Phase 2, configure SEC contact, FRED/provider secrets as needed; run actual fetches and filing reconciliations. API endpoint operation and coverage are not yet proven by this document.
4. Confirm GitHub remote/Pages/Actions access before Phase 4. No backend workaround is needed.
5. If licensed market history remains unavailable, document an incomplete Market Risk module and request a scope decision; keep official-statement and scenario work moving in their authorized phases.


## Phase 2A.1 publication hardening

Newer cumulative filing evidence cannot silently lose to an older standalone quarter. Conflicting or incompatible revision evidence aborts normalization for review. A directly reported quarter in the latest filing remains preferred over subtraction of that filing's rounded cumulative tables; no tolerance or invented correction changes source values.

Python and browser consumers validate rendered metadata, dates, timestamps, and FCF parent identities. Populated Data Center disclosures must use one nonempty compatible definition version; the site reads definition and manual-verification metadata from those records. Incomplete selected-company CapEx periods have no combined stack, with explicit missing-company/date notes and unchanged individual evidence.

Publication validates the previous snapshot as an archive, then rejects any previously non-null observation becoming null or disappearing at/after the new issuer coverage start. Older periods may intentionally roll off; new gaps remain explicit. A legitimate historical withdrawal requires a separately reviewed migration; there is no routine bypass flag. All checks run before atomic replacement. Phase 2A.1 does not refetch sources, alter financial JSON, introduce scheduling, or authorize market/rates/Outlook integration.

## Phase 2B.1 actual rates and market-data record

- Official FRED DGS3MO CSV access succeeded via curl. `public/data/rates.json` contains 752 quoted annual yields over a 2023-11-20 through 2026-11-27 requested calendar; latest non-null observation 2026-11-24. There are 35 explicit source missing markers and 317 absent source rows. Original quote text, dates, USD Treasury investment-basis percent-per-annum units, source hash and separate check/observation timestamps are preserved. Version: `bf86cbfaaa80bfef`.
- This series' official page labels it Public Domain: Citation Requested. FRED/original-agency attribution and legal links are embedded. This is a series-specific educational reuse assessment, not blanket permission for copyrighted FRED or equity-provider data. See `docs/rates-methodology.md` for evidence and limits.
- CLI: `python -m scripts.refresh_rates`; optional CSV `--http-client curl` works around local MinGW urllib timeouts. API transport uses only `FRED_API_KEY` from the environment; no key was present, so live API authentication remains unverified. API pagination, redaction and failures are unit-tested. No secret is emitted to JSON or frontend code. Raw cache is ignored and offline mode preserves retrieval time/checksums.
- No missing date is filled, no daily rate is calculated and no Sharpe or portfolio model is enabled. Future conversion and strictly prior-date/seven-day alignment policy are documented. This pipeline is manual CLI only; a future authorized schedule should check daily with bounded fetches and the same publication gates. Archive validation can waive check age but cannot claim a fresh poll.
- Future equity contracts distinguish raw and dividend/split-adjusted close, adjustment anchor/version, action evidence, exchange sessions and rights for chart display, downloadable JSON and derived series. Python/TypeScript validators and shared synthetic fixtures test those boundaries without acquiring prices. Fixtures remain outside production assets.
- `docs/MARKET_DATA_FEASIBILITY.md` records current official Tiingo/Alpha Vantage/EODHD findings. No complete public JSON/derived-series license is verified. Prefer a university entitlement with explicit export rights, or request a scoped Tiingo academic redistribution quote/waiver. Display rights alone are insufficient; provider costs and public archival/termination conditions require written agreement review before ingestion.

See `docs/market-data-contract.md` for exact contracts and testing boundaries. Capital Flow data is unchanged. No backend, database, paid account, price adapter, model or new hosting provider was introduced.

## Phase 3A Outlook baseline use

No new financial source or source correction was introduced. Outlook reads the existing version `c1357aa147de243a`, preserving source dates, links, calculation components and original observations. The initial four consolidated quarters cover 2025-07-28–2026-07-26; TTM revenue/OCF/cash CapEx/FCF are $302.969bn/$134.360bn/$7.354bn/$127.006bn, respectively; historical FCF margin is calculated as FCF/revenue (41.920460509161%). A missing value cannot be zero-filled; missing/misaligned quarters prevent that window from qualifying. An older complete window is explicitly labeled; no complete window leaves the model unavailable.

Data Center observations, including the newer 2026-10-25 period, never enter the consolidated baseline. Cash CapEx retains the productive-assets/intangible-purchase definition exception. Forward growth/margin/discount presets are illustrative assumptions, not guidance or measured facts. Quarterly projections and discounted FCF are calculated locally; neither equity prices nor FRED DGS3MO supplies the discount assumption. No baseline JSON export, source timestamp update, model backend or dataset rewrite is required. Full timing, growth conventions, formulas and limits: `docs/outlook-methodology.md`.

## Phase 3B analytics boundary

The pure engine now consumes the proposed price contract and existing annual-rate contract without acquiring or publishing equity observations. App supplies no price dataset: no production risk statistic, wealth curve, frontier or optimum is displayed. Synthetic test arrays/levels/yields remain isolated under `tests/fixtures/` and carry explicit test purpose/labels.

Future authorized inputs must cover all NVDA/SOXX/SPY expected exchange sessions and a prior close, with at least 20 aligned daily returns. Missing/non-overlapping quotes invalidate the window; do not forward-fill, intersect away missing days or bridge multiday moves as daily. Runtime DGS3MO alignment chooses a nonmissing date strictly before each return end, maximum seven days old, with a 72-hour source check, using the documented 252-session effective-rate approximation. Missing rates withhold all Sharpe/alpha/maximum-Sharpe outputs on that window; no arbitrary zero/fixed rate is substituted and no dates are dropped. Original SEC/FRED JSON and timestamps are unchanged; daily rates exist only in model memory.

Public chart, JSON and derived-series permissions, permanent-public-copy terms, actual ticker coverage, provider adjustment/corporate-action reconciliation and an audited exchange calendar remain unresolved production gates. Latest revised prices/yields do not prove vintage publication-time availability; the engine prevents future observation-date use but makes no look-ahead-free trading-backtest claim. See `docs/market-risk-methodology.md` for formulas, solver constraints, numerical tolerances and tests. No scheduled workflow or infrastructure was added.


## Phase 4A automated refresh

`refresh-data.yml` checks SEC and official FRED DGS3MO CSV together daily at 20:15 America/New_York and on manual dispatch. A validated paired release advances source-check metadata; unchanged economic datasets retain original JSON/timestamps. Existing reported dates, YTD methodology, risk-free conversion conventions and manual NVIDIA disclosures are unchanged. The normalizer still blocks ambiguous revisions; explicitly newer compatible filing revisions and FRED quote corrections retain old evidence and audit records. Previously verified values cannot disappear or become null, including older approved coverage. Failures retain the prior release.

`public/data/status.json` separates source-check time, issuer reporting-period ends, latest non-null FRED observation and manual verification. Build-only publication metadata references the public workflow; successful release completion is queried rather than inferred from build time. See `docs/automated-refresh.md` for rate limits, archives, concurrency, recovery and credential configuration. Market-price acquisition remains blocked on authorization.


Phase 4A live verification: manual GitHub run 46522886843 passed and deployed bot commit `b18a271`. Four SEC checks succeeded with unchanged financial JSON. Official FRED CSV via standard Python client added two reported quotes: 754 total, latest 2026-11-27, calendar through 2026-11-30. No historical revisions or Data Center manual date changes. Initial runner curl failures aborted before publication; no cache/provider substitute was used. Daily scheduled execution remains unobserved until the first cron event; manual end-to-end publication is verified.
