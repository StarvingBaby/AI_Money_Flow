# AI Money Flow — Codex Implementation PRD

**Project:** AI Money Flow — Following the Capital Behind the AI Boom  
**Course:** Quantitative Finance for Technology-Driven Investment Decisions (Fall 2026)  
**Target:** Public, self-updating interactive financial research website  
**Deadline:** December 13, 2026  
**Status:** Product and engineering specification; implement V1 incrementally  
**Primary deployment:** GitHub Pages

> **Instructions to Codex:** Build this as an evidence-based *interactive financial research report*, not a generic stock screener or trading application. Prioritize accurate, traceable financial data, sound calculations, and clear explanations over visual complexity. Keep the scope to three main pages. Do not fabricate financial facts or silently substitute illustrative values for real data. Read the entire document before implementing; create a short execution plan, then implement in milestones. Ask for API credentials only if a selected provider requires them; never commit secrets.

---

## 1. Assignment requirements and product goal

The instructor's *Final Project.pdf* describes an **optional** final project worth **40% of the final grade if undertaken**. The deliverable is a **publicly accessible, live/self-updating webpage or small site** using real financial data and course concepts, providing substantive analysis of the economy, companies, sectors, rates, or strategies, including a perspective on the next year. It should be suitable to show employers. A static one-time snapshot is insufficient. Grading areas: style, model accuracy, analysis quality, insight, innovative use of financial data and signals. The instructor allows topic/scope feedback and a one-time shadow grade before the last 24 hours.

**Research question:**

> Where does the money behind the AI boom come from, where does it go, and are the financial returns sufficient to justify the risks?

**Research thesis to test, NOT assume as fact:**

> AI infrastructure investment is growing rapidly, but the economic benefits and financial risks may be distributed unevenly between companies funding infrastructure and the suppliers benefiting from that spending.

**Critical distinctions:**
- A hyperscaler's *total CapEx* is **not** the amount it paid NVIDIA. Do **not** represent it as a literal company-to-company payment flow.
- NVIDIA share-price gains are **not** company cash inflows.
- Correlation of spending and revenue is **not proof of causation**.
- Market returns, financial results, model estimates, and future assumptions must be clearly differentiated.
- Public financial statements do **not** isolate the entire AI industry's ROI; acknowledge observability limits.

**Scope:** Four core companies: NVIDIA (NVDA), Microsoft (MSFT), Alphabet (GOOGL/GOOG corporate issuer), Meta (META). Market comparators: NVDA, SOXX, SPY. Prefer 3–5 years of quarterly reported history where consistently available, and 1–3 years of daily market history, without sacrificing data integrity.

## 2. Audience and success criteria

Audience: course instructor, classmates, SWE/fintech recruiters, technically literate readers new to quant finance.

Users should be able to:
1. Understand who funds AI infrastructure investment, and see a defensible proxy for where the money is going.
2. Compare funding company cash flow/capital intensity and NVIDIA's data center revenue/cash generation.
3. Quantify historical market risk versus return for AI-linked investments.
4. Adjust a hypothetical portfolio and see mathematically consistent results immediately.
5. Explore simple *one-year* forecast assumptions, with stated uncertainty and without pretending to predict an exact stock price.
6. Inspect a chart's source, as-of date, definitions, and formulas.

**V1 is successful when:** the public Pages URL works; automatic refreshes run without a server; all published figures have sources/periods/units; every meaningful chart includes an analytical takeaway with qualifications; computations pass tests; mobile and desktop layouts are usable.

## 3. Site navigation and visual language

Only **three primary pages/tabs**:

1. **Capital Flow** — Where does the money come from and go?
2. **Market Risk** — Is investing in this theme worth the historical risk?
3. **Outlook** — How sensitive is the next year to different assumptions?

Optional lightweight About/Methodology drawer or modal, **not** a fourth major page.

Style: polished editorial financial research, quiet professional palette (e.g., navy/ink, neutral grays, one accent), responsive layout, clear typography and white space. Financial content > decoration. Avoid generic trading-dashboard clutter, unnecessary animation, heavy 3D, fake live-ticker visuals, or hero stock photos. Each page follows:

**Research question → data visualization → quantified findings → limitations/interpretation → sources and freshness.**

Shared UI:
- Header with project title, page navigation, concise research thesis, and latest successful data-refresh timestamp.
- Period selectors labeled accurately (calendar or company fiscal period as applicable).
- Tooltips with amount, unit, period, numerator/denominator where relevant.
- Expandable **How is this calculated?** explanation for each advanced metric.
- Source link and **Reported / Calculated / Assumption** indicator.
- Responsive charts, accessible keyboard interactions, visible loading/error/empty states.
- Small footnote: educational research, not investment advice.

## 4. Page 1 — Capital Flow (highest priority)

**Question:** Who is investing in AI infrastructure, who is capturing business growth, and does growth translate into cash?

### Visualization 1: Hyperscaler Investment Explorer

Companies: Microsoft, Alphabet, Meta. Compare quarterly **cash CapEx** under a consistent, explicitly stated definition, along with revenue and operating cash flow.

**Core interactions:**
- Toggle any company on/off.
- Switch **Absolute CapEx ($ billions)** vs **CapEx / Revenue (%)** vs **Operating cash flow / CapEx (x)**.
- Hover a quarter to show source period and company-specific fiscal/calendar caveat.
- Optional growth view: YoY CapEx growth calculated only with valid comparable four-quarter history.

**Metrics:**
- `cash_capex = cash outflows for purchases of property, plant and equipment` as standardized per issuer and disclosure; report any known omissions (finance leases, equipment acquired but unpaid, etc.).
- `capex_intensity = cash_capex / revenue`.
- `cash_coverage = operating_cash_flow / cash_capex` if denominator > 0; show N/A otherwise.
- `yoy_growth = current_comparable_quarter / corresponding_prior_year_quarter - 1` when meaningful.

**Important:** Many cash flow disclosures are year-to-date accumulations. Derive standalone quarterly cash flows by differencing YTD periods and using annual figures for Q4 where valid. Respect each issuer's fiscal year/calendar boundaries. Never assume all issuers' “Q3” covers the same dates.

### Visualization 2: Spending vs NVIDIA Data Center Growth

Two aligned, clearly labeled series or indexed growth series:
- Aggregated CapEx of the selected funding companies (interpret as **proxy**, not GPU spend).
- NVIDIA **Data Center segment revenue**, sourced from NVIDIA IR quarterly release/filing, with fiscal period dates.

**Interactions:** toggle **$ amounts** versus **YoY %**, switch raw versus indexed-to-100 series when valid, optional lag selector `0 / 1 / 2 quarters` with clear note that lagged correlation is descriptive, not causal.

**Methodology warning:** Align comparisons by actual period end dates or an explicitly documented mapping; if exact quarter alignment is imperfect, show dates rather than silently treating labels as equivalent. Do not sum a subset and call it “industry-wide” CapEx. No exact inferred dollars paid to NVIDIA.

### Visualization 3: NVIDIA's Cash Conversion

Time series of NVIDIA total revenue, operating cash flow, cash CapEx, derived FCF, and FCF margin. Avoid unreadable five-series plots: permit metric tabs or two linked subcharts.

**Metrics:**
- `free_cash_flow = operating_cash_flow - cash_capex` (specify this common simplification, not a GAAP line item).
- `fcf_margin = free_cash_flow / revenue`.
- Optional revenue growth and operating cash-flow growth YoY.

**On-page research writing:** 2–4 sentences of verifiable interpretation based on **computed** latest numbers, not invented fixed claims. These can be template-driven using computed comparisons, and should disclose where conclusions are interpretive. If insufficient data, show a transparent “insufficient data” note rather than asserting a trend.

## 5. Page 2 — Market Risk (main course-knowledge showcase)

**Question:** Does exposure to NVIDIA/semiconductors provide enough return to compensate for historical volatility and concentration risk?

### Visualization 4: NVDA vs SOXX vs SPY — historical performance

- Indexed total-return wealth chart (initial $100), where data are legally sourced and dividend/split adjustments are validated.
- Time selector: 3M / 1Y / 3Y / maximum available.
- Summary table: trailing cumulative return, annualized historical volatility, historical Sharpe ratio, beta vs SPY, correlations.
- Consistent adjusted **total-return** handling; do not mix adjusted and unadjusted series. Clearly disclose whether dividends are reinvested and what the chosen source actually adjusts.
- Use end-of-day/historical data, not intraday live prices.

**Core formulas:**

```text
Simple daily return:     r_t = P_t / P_(t-1) - 1
Log daily return:        l_t = ln(P_t / P_(t-1))
Cumulative return:       PRODUCT(1 + r_t) - 1
Annualized vol:          STDEV(daily simple returns) * sqrt(252)
Annualized arithmetic
  expected-return proxy: MEAN(daily simple returns) * 252
Historical Sharpe:       [annualized mean simple excess return] / annualized volatility
Beta (vs SPY):          COV(daily returns_i, daily returns_SPY) / VAR(daily returns_SPY)
Correlation:             CORREL(aligned daily returns_i, daily returns_j)
```

Use a consistent return convention. If using daily risk-free yields, transform an annualized risk-free yield into a compatible daily return before calculating daily excess returns; explain approximation and holiday/date alignment. Annualization assumes ~252 trading days and a simple scaling approximation, not a universal identity. Do not conflate an arithmetic historical mean, realized CAGR, and CAPM expected return.

**Course tie-in:** CCR/log returns, arithmetic vs geometric mean, volatility, covariance, correlation, Sharpe, beta/CAPM; optional alpha discussion should distinguish regression intercept from theoretical risk-adjusted alpha.

### Visualization 5: Interactive Portfolio Risk Simulator (signature interaction)

**Stocks:** NVDA, SOXX, SPY. **Default weights:** e.g. 30% / 30% / 40%, labeled *illustrative*, not a recommendation.

**Interaction:** user adjusts two sliders; third weight auto-balances to ensure total = 100%. Optionally use three inputs with normalization and validation, but never allow inconsistent weights. V1: **long-only**, each weight 0–100%, sum = 100%; no leverage, shorts, or transaction costs.

**Immediate outputs:**
- Portfolio's historical annualized arithmetic mean return.
- Annualized volatility.
- Historical Sharpe ratio.
- Comparison with equal-weight portfolio and SPY benchmark.
- Scatter plot of risk (x-axis) vs expected-return proxy (y-axis), highlighting user portfolio; optionally illustrate sampled feasible portfolios and an approximate efficient frontier if time and verification permit.

**Math:**

```text
E[R_p] = Σ_i w_i E[R_i]
σ_p² = wᵀ Σ w
Σ_ij = annualized covariance of aligned daily simple returns (daily covariance * 252)
σ_p = sqrt(max(σ_p², 0))  // numeric safety, not a fix for invalid data
Sharpe = (E[R_p] - R_f) / σ_p
```

**Assumptions:** Historical estimates only, not future-return forecasts. SPY and SOXX have overlapping exposure; diversification is not assured. The displayed values should use identical windows and common trading dates, with no look-ahead. Explain *portfolio weights vs rebalancing*: for the modeled annualized single-period weighted returns use the same time-aligned daily series; if visualizing actual wealth paths, define daily rebalanced or buy-and-hold explicitly rather than treating them as equivalent.

**Micro-interaction:** **Explain this metric** popover showing equation, numerator/denominator, units, and practical interpretation. No simulated claim of “guaranteed optimal allocation.”

## 6. Page 3 — Outlook (small, honest scenario model)

**Question:** What happens to NVIDIA's next-year modeled cash generation if AI investment and company economics evolve differently?

### Visualization 6: Scenario Playground

Three clearly labeled scenarios: Bull / Base / Bear. Each has user-editable assumptions, **not forecasts from an authoritative source**:
- Revenue growth `g` relative to latest trailing-twelve-month (TTM) NVIDIA revenue baseline.
- FCF margin `m` (assumed).
- Discount rate `r` (assumed effective annual rate).

Derived:

```text
Revenue_next_year = latest_TTM_revenue * (1 + g)
FCF_next_year = Revenue_next_year * m
PV_of_next_year_FCF = FCF_next_year / (1 + r)
```

**Interaction:** sliders and numeric controls with bounded ranges, three preset scenario buttons, reset, comparison of model outputs, tiny sensitivity chart/table for growth vs margin or discount rate. Defaults may be computed from trailing historical ranges or intentionally illustrative; ALWAYS label their provenance.

**Important:** The **PV of one year's FCF is not a company equity value or stock target**. Do not call this a full discounted cash flow valuation. No claim to infer hyperscaler investment causally from NVIDIA growth. A full DCF (multi-year cash flows, terminal value, net debt/shares, etc.) is **out of scope** for V1.

## 7. Data source plan and precise schema

### 7.1 Primary sources

1. **SEC EDGAR companyfacts / submissions API**: https://www.sec.gov/search-filings/edgar-application-programming-interfaces — issuer revenue, OCF, PPE cash additions, net income, gross profit where available. Use company CIK lookup and official filing references. SEC data endpoints generally should be called from scheduled Python jobs, not directly from browser (cross-origin restrictions). Respect SEC fair access limits and send a descriptive User-Agent with contact information configured by repository variables.
2. **Company Investor Relations and actual quarterly 10-Q/10-K reports:** NVIDIA data center revenue, cash CapEx definitional nuances, capital commitments; investor filings for Microsoft/Alphabet/Meta. Use official published metrics and exact period end dates.
3. **FRED**: https://fred.stlouisfed.org/docs/api/fred/ — use a clearly defined short Treasury yield (e.g. DGS3MO), retain units, effective dates, update lag, and yield-to-return conversion assumptions.
4. **Historical market prices**: choose a provider with **legally acceptable public-site redistribution/display terms**, workable history, adjusted-price semantics, and reliable daily refresh. `yfinance` may be used only for local research/prototyping if permitted by its and Yahoo's applicable terms; **do not assume it is a licensed production display API**. The app must isolate this provider behind a Python data adapter so it can be replaced. If no permitted public price provider is secured, explicitly document the blocker; do not violate terms or mislabel prices.

### 7.2 Financial record schema (canonical, after standardization)

```text
FinancialRecord:
  issuer: string                    # NVDA / MSFT / GOOGL / META
  metric: string                    # revenue / cash_capex / operating_cash_flow / etc.
  value: number | null
  currency: USD
  scale: raw_usd                     # store raw amounts; display billions in UI
  period_start: YYYY-MM-DD | null
  period_end: YYYY-MM-DD
  period_type: quarter | fiscal_year | ttm
  fiscal_year: number | null
  fiscal_quarter: string | null
  filed_at: YYYY-MM-DD | null
  source_url: string
  source_document: string | null
  source_tag: string | null         # XBRL or explicit IR disclosure
  provenance: reported | calculated | assumption
  methodology_note: string | null
  retrieved_at: ISO datetime
```

**Candidate XBRL tags, to check per issuer (NOT unconditional mappings):**
- `RevenueFromContractWithCustomerExcludingAssessedTax`, `Revenues`.
- `NetCashProvidedByUsedInOperatingActivities`.
- `PaymentsToAcquirePropertyPlantAndEquipment`.
- `NetIncomeLoss`, `GrossProfit`.

Use a **per-issuer mapping/normalization file**; verify actual tag semantics, sign conventions, filing version, units, consolidated scope, fiscal-year boundaries, and restatements. The numbers for a cash flow cumulative report must be converted to standalone quarterly data correctly; never blindly treat YTD as one quarter. Fiscal Q4 may be derived as full fiscal year minus YTD Q3 where source periods are compatible. Prefer latest filed value with transparent restatement handling.

**SegmentRecord:** issuer, segment (`data_center`), revenue, fiscal period start/end, source URL/document, `reported` status.

**PriceRecord:** ticker, date, adjusted_total_return_price or an explicitly stated alternative, source, corporate-action policy, retrieved timestamp.

**RatesRecord:** date, series ID, raw quoted yield, unit/basis, derived daily rate where calculated, source.

**DerivedMetric:** metric name, value, unit, calculation definition, component source record IDs/period, status `calculated`, timestamp.

### 7.3 Metadata and provenance

Every visual should link to original evidence and show whether a number is **Reported**, **Calculated**, or an **Assumption**. Store missing values as `null` with explanation, never `0` merely to fill gaps. Use exact start/end dates in tooltips, and display which companies were included in the aggregate.

**Reliability rules:**
- Validate nonduplicated issuer+metric+period, no invalid mixed currency, no negative spending from incorrectly interpreted cash-flow signs, no division by zero, no unaligned dates, and no silently missing ticker series.
- Report data-quality validation in CI; fail the refresh if critical checks fail; preserve last known good site dataset rather than publishing corrupt files.
- Document material differences between cash CapEx and company-defined total CapEx.
- Refresh source dates and filings incrementally; do not issue excessive SEC requests.
- If automatic extraction of NVIDIA segment metrics isn't robust, use a checked-in, source-cited quarterly CSV maintained through a documented manual update process, with clear *last manually verified* date. Everything else should continue to update automatically. Make this limitation transparent.

## 8. Deployment and runtime architecture

**Stack:** React + TypeScript + Vite; Recharts (or similarly lightweight charting library); Python 3 + pandas + NumPy for ETL and verified quant calculations; Github Actions for cron/CI/Pages deployment; JSON static datasets; GitHub Pages hosting. No database, auth, Flask, Docker, paid cloud service, real-time websocket, LLM agent, or persistent backend for V1.

```text
Official filings / FRED / approved historical price source
                  ↓ (scheduled Python ingestion)
     Normalize → validate → calculate → JSON
                  ↓ (GitHub Actions)
          GitHub Pages deployment
                  ↓
     React frontend loads published JSON
                  ↓
    All user interactions happen locally
```

**Refresh schedule:** Daily scheduled checks for market series, rates, and newly filed financial statements; quarter-level figures only change when new filings arrive. GitHub Actions cron is best-effort, not guaranteed at a precise minute. Show **Last successful update** and **data as-of date**. Support manual workflow dispatch for maintainer, not a public per-visitor refresh endpoint. Configure `Vite base` for Pages project repository route; use hash routing or SPA fallback compatible with GitHub Pages.

**Proposed layout:**

```text
ai-money-flow/
├── README.md
├── docs/
│   └── methodology.md
├── src/
│   ├── pages/             # CapitalFlow, MarketRisk, Outlook
│   ├── components/        # Charts, controls, metric explanations, source badges
│   ├── lib/               # presentation calculations and validation
│   └── types/
├── public/data/
│   ├── financials.json
│   ├── market_metrics.json
│   ├── outlook_baseline.json
│   └── metadata.json
├── scripts/
│   ├── fetch_financials.py
│   ├── fetch_market_data.py
│   ├── fetch_rates.py
│   ├── normalize_financials.py
│   ├── calculate_metrics.py
│   └── validate_data.py
├── tests/
├── .github/workflows/
│   ├── refresh-data.yml
│   └── deploy.yml
├── vite.config.ts
└── package.json
```

The exact file split can change for simplicity. Prefer a clean, maintainable design over excessive abstraction.

## 9. Interaction priorities

| Priority | Interaction | Page | Why it matters |
|---|---|---|---|
| P0 | Company toggles + CapEx/ratio switch | Capital Flow | Compare actual funding-company economics |
| P0 | Date range switch + price metric tooltip | Market Risk | Understand historical risk by horizon |
| P0 | Portfolio weight sliders (sum=100%) | Market Risk | Directly applies Markowitz theory |
| P0 | Bull/Base/Bear presets and assumption sliders | Outlook | Explore financial uncertainty |
| P0 | Explain-the-math tooltip/popover + source disclosure | All | Shows course comprehension and traceability |
| P1 | Spending/revenue lag exploration | Capital Flow | Adds critical analytical depth, with caveat |
| P1 | Sampled portfolio risk/return scatter / frontier | Market Risk | Stronger quantitative portfolio presentation |
| P2 | Shareable scenario via query-string URL | Outlook | Portfolio polish if time permits |

**Interactive behavior requirements:** Changes update immediately without API roundtrips or page reload; state never yields NaN/Infinity or totals other than 100%; reset restores deterministic defaults; tooltips remain accessible on keyboard/touch; explicit input boundaries and units.

## 10. Analytical commentary: no generic LLM claims

Each page needs 2–4 evidence-driven insights, e.g.:
- A quantified latest-period comparison, with clear date basis.
- A comparison against prior-year/other firm/benchmark.
- An interpretation linked to an actual class concept.
- A caveat or alternative explanation.

Prefer deterministic templates powered by verified derived metrics plus a brief authored methodological paragraph. Do **not** call an LLM to hallucinate or dynamically generate unsupported insights. Do **not** assert a trend without sufficiently comparable periods. Consider “not enough comparable periods” an acceptable result.

## 11. Course concept coverage

| Concept | Where applied |
|---|---|
| Simple returns / log return (CCR) | Historical daily performance |
| Arithmetic vs geometric returns, realized growth | Metric explanations; comparison of mean vs compounded wealth |
| Standard deviation / volatility / variance | Annualized market risk |
| Covariance / correlation | Co-movement and portfolio risk |
| Sharpe ratio and risk-free rate | Historical risk-adjusted performance |
| Portfolio weights / Markowitz theory | Interactive weight simulator |
| Efficient frontier | P1 (if robustly tested), not required to ship first |
| CAPM / beta / alpha | SPY beta and cautious CAPM explanation |
| Discounting / NPV | Present value of modeled next-year FCF |
| Data rigor / adjustment for corporate actions | Price return preparation |

Not every concept in the course is needed: **options, Greeks, spreads, market microstructure** may remain out of scope. Depth is better than a scattershot display. Financial-statement analysis complements the quant curriculum, but the market-risk and outlook pages explicitly implement core class material.

## 12. Testing and acceptance criteria

### Numerical tests
- Daily returns from known tiny price array; log return conversion; compounding consistency.
- Annualized mean vs realized CAGR are not accidentally interchanged.
- Annualized volatility uses `sqrt(252)`, annualized arithmetic return uses `252`.
- Covariance matrix symmetry and positive semidefinite check within reasonable floating tolerance; portfolio formula matches direct weighted daily-return calculation for same rebalancing convention.
- Beta/correlation calculated on aligned non-null daily observations; no forward-fill across missing market days by default.
- Risk-free conversions documented and consistent with Sharpe period.
- Quarterly YTD→standalone Q conversion across fiscal-year boundaries and Q4, including edge-case source records.
- FCF sign and unit correctness; denominator zero yields N/A.
- Portfolio slider weights never sum to anything other than 1 within numeric tolerance; outputs finite.
- Scenario formula and reset tested using simple known numbers.

### Data tests
- Four issuers' critical metrics present across several comparable periods OR explicitly flagged missing.
- Every displayed financial value can be traced to official `source_url` plus exact dates.
- Daily market data adjusted correctly for splits and dividends; price-source permission documented.
- Data freshness, missingness and last known good behavior on API failures.
- For each issuer, manually reconcile at least **two quarters** of CapEx and OCF values against filing; reconcile NVIDIA data center revenue to official quarter announcements.

### UI and deployment tests
- All three pages work on desktop and mobile.
- Public GitHub Pages URL loads direct route and refresh.
- Charts are keyboard/touch accessible as feasible; source links open valid reference pages.
- Show user-facing loading and error states when datasets unavailable.
- Data workflow can run manually and via schedule; site updates without manual page editing.
- No API credentials in git or browser bundle.
- Include `README` with architecture, setup, how to deploy, data sources, refresh strategy, and limitations; `docs/methodology.md` with formula definitions and source mapping.

## 13. Suggested build milestones for Codex

**M0 — Repository and source feasibility (highest risk first)**
- Initialize Vite React TypeScript site, bare GitHub Pages deploy, minimal nav.
- Prototype official SEC extraction for all four issuers and identify verified per-issuer tags.
- Establish reliable NVIDIA Data Center Revenue source/update procedure.
- Select and document an approved historical price-data source (do not promise production publication before license check).
- Produce `docs/data_audit.md`: source, field, availability, quality, known gaps.
- **Do not design polished chart visuals before data audit.**

**M1 — ETL and validated JSON**
- Implement normalization, quarterly conversions, sources metadata, provenance, tests.
- Generate stable JSON schemas and last-success timestamps.
- Fail-safe workflow to retain last known good datasets.

**M2 — Capital Flow page**
- Three core visuals; company/metric controls; analytical text; sources and caveats.

**M3 — Market Risk page**
- Historical total return + metrics; interactive portfolio sliders; explainable formulas.

**M4 — Outlook page**
- One-year scenario calculator with assumptions and sensitivity; no misleading price target.

**M5 — Review and launch**
- Run calculation unit tests; manual spot-check against source filings; mobile review; deploy and verify GitHub Pages.
- Write meaningful README/LinkedIn/resume project summary only after verifying completed behavior.

**Scope cut order if time runs short:** Drop P2 interactions → lag selector → efficient frontier → extra metrics. **Never drop data provenance, validation, self-updating behavior, or meaningful financial interpretation.**

## 14. Non-goals

- Real-time stock quote fetching by every site visitor.
- Paid or high-frequency market feeds.
- Algorithmic trading, personalized investment advice, broker integration.
- Full industry-wide AI ROI claims or impossible accounting trace of actual GPU supplier payments.
- Arbitrary company search, user accounts, persistent portfolios, database.
- Full equity DCF / target price based on a one-year cash flow estimate.
- Unverified “AI-generated market insights.”

## 15. Final instruction to Codex

**Start with M0.** In the initial response, summarize your proposed repository setup and any source limitations in a brief plan. Then implement the project stepwise, test each milestone and keep a checklist. Make reasonable choices autonomously, but if a production data provider's terms prevent public data display, do not work around the restriction: record the blocker and implement the provider adapter using only permitted data. Any sample/demo figures must be explicitly labeled as illustrative and must never appear in a production research summary as reported financial data.

**Quality standard:** The finished product should read like a concise, evidence-backed interactive quant-finance research report, not a decorative dashboard.
