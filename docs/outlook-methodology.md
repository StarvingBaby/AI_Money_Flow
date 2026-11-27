# NVIDIA Outlook — quarterly scenario model v1

Phase 3A, November 27, 2026. The owner's quarterly-compounding/discounting instruction supersedes the PRD's earlier single year-end formula. This is a conditional cash-flow scenario, not a company valuation, stock target or recommendation.

## Verified historical baseline

Read the existing validated `financials.json`; do not refetch or modify observations. Select the most recent complete window of **four consecutive NVIDIA consolidated quarters**, with exactly one revenue, OCF, cash CapEx and FCF record per quarter. Require integer USD/raw-USD values, valid standalone durations, matching metric dates/fiscal labels, sequential fiscal quarters, no gaps/overlaps, a full 52/53-week-compatible annual span and FCF = OCF − cash CapEx. TTM revenue must be positive. Zero is never a substitute for null.

If newer quarters are incomplete, an older complete four-quarter window can be used only with an explicit notice of both its end and the newer consolidated coverage. If none exists, chart/results remain unavailable. Duplicate observations fail closed. Original record IDs, filing dates, source URLs and calculation inputs remain accessible in the baseline evidence table; TTM totals and historical margin are **calculated**, not separately reported GAAP line items.

Initial baseline, dataset `c1357aa147de243a`:

| Fiscal quarter | Exact reported interval |
| --- | --- |
| FY2026 Q3 | 2025-07-28 – 2025-10-26 |
| FY2026 Q4 | 2025-10-27 – 2026-01-25 |
| FY2027 Q1 | 2026-01-26 – 2026-04-26 |
| FY2027 Q2 | 2026-04-27 – 2026-07-26 |

| Derived historical measure | Raw USD (margin in %) |
| --- | ---: |
| TTM revenue | 302,969,000,000 |
| TTM operating cash flow | 134,360,000,000 |
| TTM cash CapEx | 7,354,000,000 |
| TTM free cash flow | 127,006,000,000 |
| Historical FCF margin | 41.920460509161% |

These totals are sums of the 16 identified normalized records in `public/data/financials.json`, derived from the SEC observations retained there. The newer 2026-10-25 Data Center disclosure is **excluded**. It is neither consolidated revenue nor evidence of a complete consolidated quarter. Baseline-end date and source-check date are distinct; an overdue source check remains disclosed.

## Projection convention and units

Inputs `g`, `m`, `r` below are decimals; UI controls/presets store percentages and divide by 100 exactly once. Presets remain intentionally illustrative: Bear −10%/25%/14%, Base 20%/40%/10%, Bull 45%/55%/8% (annual run-rate growth / FCF margin / effective annual discount). They are not estimated forecasts or company guidance. Bounds are −50…100%, −20…80%, 0…30%, respectively; reject invalid or nonfinite inputs rather than returning NaN/Infinity.

```text
R0 = TTM revenue / 4
gq = (1 + g)^(1/4) − 1
Revenue_q = R0 × (1 + gq)^q, q = 1, 2, 3, 4
FCF_q = Revenue_q × m
rq = (1 + r)^(1/4) − 1
PV_q = FCF_q / (1 + rq)^q
Four-quarter revenue = Σ Revenue_q
Four-quarter FCF = Σ FCF_q
Four-quarter FCF PV = Σ PV_q
```

`effectiveQuarterlyRate` uses the equivalent stable expression `expm1(log1p(annualRate)/4)`. At a 12% effective annual discount rate the quarterly rate is about 2.873734%, with first discounting at q=1. Equivalently `PV_q = FCF_q / (1+r)^(q/4)`; golden tests use this independent expression.

Growth describes annualized change in the **quarterly run rate**. Starting from the TTM average smooths seasonality and may differ substantially from the latest quarter's run rate. Thus Q+4 revenue is `R0 × (1+g)`, while the sum of the four modeled quarters is **not** `TTM × (1+g)`. The UI separately reports the calculated total-period revenue change versus TTM to prevent confusing those measures.

Model time zero is the **baseline end**, not today's date or the SEC filing date. Q+1…Q+4 are equal 0.25-year steps; no exact future NVIDIA fiscal dates are invented. Some modeled periods can already be elapsed relative to today when consolidated source coverage is older. This is a scenario anchored to a dated snapshot, not a live nowcast or point-in-time backtest.

## Sensitivity, provenance and limitations

The sensitivity table varies one assumption at a time by ±5 percentage points, clipped to bounds and labeled with its actual value. Other parameters remain fixed. Positive cash-flow PV falls as discount increases; negative cash-flow PV moves toward zero. All scenarios and sensitivity cases run locally on the already loaded baseline; no new network requests occur on control changes.

- Historical inputs are reported or normalized/calculated observations; TTM and historical margin are derived. Forward parameters are **assumptions**, and projected revenue/FCF/PV are **calculated scenario outputs**, never reported financial facts.
- NVIDIA's cash CapEx concept includes certain intangible-asset purchases. Project FCF is the stated simplified OCF-minus-cash-CapEx measure and can differ from company-defined FCF; retain that definition rather than silently changing it.
- A constant FCF margin projects FCF directly; the model does not separately forecast OCF, CapEx, financing, seasonality or business segments. Negative margins/cash flows are permitted.
- The discount rate is an effective annual user assumption, not estimated WACC and not taken from FRED DGS3MO. No market-price data enters the model.
- Four-quarter discounted FCF excludes terminal value, net debt, share count, later cash flows and other valuation adjustments. Its sum is **not enterprise value or equity value**.
- Financial source values/timestamps remain unchanged. Further statement reconciliation, scheduled refresh and licensed Market Risk data remain separate work.

Implementation: pure functions in `src/lib/outlook.ts`, UI in `src/pages/Outlook.tsx`, chart/table in `src/components/OutlookChart.tsx`. Tests cover TTM continuity/missing data, historical reconciliation, compounding, fractional-year discounting, zero/negative/boundary inputs, sensitivity, presets/reset and immediate browser updates without repeat fetches.

Focused acceptance is recorded in [outlook-acceptance.md](outlook-acceptance.md), including original-source reconciliation and independent high-precision reference tests. The intangible-purchase caveat is also always visible beside the historical baseline.
