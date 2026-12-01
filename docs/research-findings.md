# Capital investment, cash coverage and supplier growth

Phase 4B research snapshot, November 30, 2026. Financial dataset **c1357aa147de243a**, extraction cutoff 2026-11-26; its later successful source check is a separate fact. Amounts below are **USD billions**, not market values. These dated findings are not automatically rewritten; the website recomputes its observations from the loaded validated dataset and current selection.

## Hypothesis and questions

Hypothesis to examine, not assume: infrastructure investment and supplier growth can expand while the cash burden differs across funding companies. Public statements cannot establish the AI industry's return on investment.

1. How aggressively are Microsoft, Alphabet and Meta investing relative to their revenue?
2. Does their operating cash flow cover contemporaneous cash capital spending?
3. How does selected-company CapEx growth compare descriptively with NVIDIA Data Center revenue growth?

## 1. Investment intensity: Meta invests most per revenue dollar

For **2026-07-01–2026-09-30**, Meta's cash CapEx / revenue was **52.54%**, compared with **42.66%** for Microsoft and **40.25%** for Alphabet. Alphabet had the largest absolute cash CapEx, so ranking absolute spending and ranking intensity answer different questions.

| Company | Cash CapEx | Revenue | CapEx / revenue |
| --- | ---: | ---: | ---: |
| Microsoft | 39.367 | 92.279 | 42.66084375% |
| Alphabet | 51.355 | 127.577 | 40.25412104% |
| Meta | 33.942 | 64.601 | 52.54098234% |

Formula: `100 × matched-quarter cash CapEx / revenue`. Microsoft calls this FY2027 Q1; Alphabet and Meta call it FY2026 Q3. The **actual intervals match**; their fiscal-quarter names do not. Quarterly CapEx growth year over year compares each issuer to its own previous fiscal year's corresponding quarter: Microsoft **102.99%**, Alphabet **114.40%**, Meta **80.26%** for these September-end quarters.

Economic relevance: intensity measures current cash investment per revenue dollar, not the return those assets will earn. Company-wide cash PPE includes buildings and non-AI assets and omits relevant noncash/financing items; it is not an isolated AI-spending measure.

Sources: [Microsoft filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/), [Alphabet filing](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/), [Meta filing](https://www.sec.gov/Archives/edgar/data/1326801/000162828026066773/). The source JSON retains original XBRL observations, filing/accession metadata and YTD-difference parents. These are normalized standalone quarters, not cumulative cash flows mislabeled quarterly.

## 2. Cash coverage: Alphabet's quarterly spending exceeds OCF

For the same **2026-07-01–2026-09-30** interval, Alphabet's OCF was **42.290** against **51.355** cash CapEx: coverage **0.82348359×**. Project FCF was **−9.065**, with FCF margin **−7.10551275%**. This was the lowest cash coverage among the three selected firms.

| Company | OCF | Cash CapEx | OCF / CapEx | FCF |
| --- | ---: | ---: | ---: | ---: |
| Microsoft | 58.000 | 39.367 | 1.47331521× | 18.633 |
| Alphabet | 42.290 | 51.355 | 0.82348359× | −9.065 |
| Meta | 32.785 | 33.942 | 0.96591244× | −1.157 |

Alphabet's coverage declined from **0.86966877×** in **2026-04-01–2026-06-30**, when OCF was **39.069** and cash CapEx **44.924**. Those quarters are consecutive and use the same source concepts. Formulas: `coverage = OCF / cash CapEx`; `FCF = OCF − cash CapEx`; `FCF margin = 100 × FCF / revenue`.

Economic relevance: quarterly operating cash generation did not cover this cash-investment measure at Alphabet or Meta. This does **not** establish which financing source paid for assets, prove financial distress, or show that an AI project destroys value. Working-capital timing, seasonality, existing cash, financing and CapEx definitions affect interpretation. FCF here is the stated simplified project measure, not cash remaining after every obligation. Evidence and current/prior input records are available in the site's finding-evidence table and the filing links above.

## 3. Growth: both series increased over a disclosed, offset window

The default three-year request yields **11 valid paired quarters**, with no interpolation. The common positive baseline pair is:

- Three-company cash CapEx: **29.364**, **2024-01-01–2024-03-31**.
- NVIDIA Data Center revenue: **22.563**, **2024-01-29–2024-04-28**.

The latest pair is:

- Three-company cash CapEx: **124.664**, **2026-07-01–2026-09-30**.
- NVIDIA Data Center revenue: **107.610**, **2026-07-27–2026-10-25**.

Index each series against **its own** baseline: `100 × observation / baseline`. The latest CapEx index is **424.54706443** (**+324.55%** from its baseline); Data Center is **476.93125914** (**+376.93%**). These are total changes across the stated window, not annualized growth or investment returns.

Latest quarterly YoY: cohort CapEx **62.176 → 124.664**, **+100.50180134%**, comparing July–September 2025 with July–September 2026. Data Center **51.215 → 107.610**, **+110.11422435%**, comparing **2025-07-28–2025-10-26** with **2026-07-27–2026-10-25**. The cohort is identical in numerator and denominator; each company's fiscal year/quarter and CapEx concept are checked before aggregation. Prior-year inputs may fall outside the visible history window and remain in the evidence.

Pairing is an explicit descriptive convention: map NVIDIA to the **immediately preceding calendar quarter-end**, at most **35 days earlier**, and require overlap of at least half the shorter interval. Baseline ends differ by **28 days** with **63 overlapping days**; latest ends differ by **25 days** with **66 overlapping days**. No values are moved, filled or interpolated. The plot uses calendar anchors while tables/tooltips retain original intervals. Incompatible/duplicate disclosures, missing companies, invalid baselines or unsupported YoY observations remain unavailable; newer unmatched periods are disclosed rather than presented as current joint coverage.

NVIDIA source: [official FY2027-recast Data Center trend table](https://s201.q4cdn.com/141608511/files/doc_financials/2027/Q327/Rev-by-Mkt-Qtrly-Trend-Q327.pdf), plus exact-date evidence and manual verification in `data/manual/nvidia_data_center.csv`. This is **market-platform revenue**, not the broader Compute & Networking reportable segment. All populated observations share `FY2027-recast`; older unverified Data Center values remain missing.

Economic relevance: both measures expanded, while their growth rates differ. This is evidence about investment and supplier activity on offset reporting intervals. It is **not** evidence of direct dollar payments, causation, a correlation estimate, industry-wide spending, AI-specific ROI or sustainable future growth. Selecting fewer companies changes the explicitly named cohort and its baseline; it never becomes the full three-company or industry total.

## Implications for the next 12 months — conditional, not observed

If cash CapEx continues to rise faster than OCF, coverage would fall arithmetically; stronger operating cash generation could instead offset that burden. Neither path is established by the observations. Monitor subsequent matched periods and definition-compatible disclosures; daily checks do not create new quarterly facts or automate Data Center verification.

The existing Outlook provides an **illustration**, not an inference from the growth comparison: Base assumptions of **20% effective annual run-rate growth, 40% FCF margin, 10% effective annual discount** produce **339.978** revenue, **135.991** FCF and **127.998** four-quarter FCF PV from its **302.969** TTM revenue baseline. These are calculated conditional outputs with constant margin, not forecasts or company guidance. The model uses `gq=(1+g)^(1/4)−1`, `rq=(1+r)^(1/4)−1`, quarter-end cash flows, and `Σ FCFq/(1+rq)^q`.

That model's time zero is its consolidated baseline end **2026-07-26**; some modeled time has already elapsed. It is not a November-2026-to-November-2027 calendar forecast. The newer Data Center quarter is **not** combined with older consolidated revenue. NVIDIA's cash CapEx includes certain intangible purchases; this limitation remains in Outlook and cash-conversion notes. The four-quarter PV is neither enterprise nor equity value. No price target or investment recommendation follows. See [Outlook methodology](outlook-methodology.md).
