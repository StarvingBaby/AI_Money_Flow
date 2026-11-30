# AI Money Flow — code review

Reviewed commit `d1983424a5ad22c7ef48556a2595e072583d8dd4` against the PRD and approved Phase 2A scope. Original review: no implementation changes made. The Phase 2A.1 resolution record below supersedes the original finding statuses. No P0 issue found. P1 means resolve before unattended data refreshes or a final research release; P2 means bounded correctness, usability, or regression protection.

The current snapshot has not been shown to contain incorrect financial amounts. The fault-injection results below concern synthetic revisions or mutated copies, not the published dataset.

## Confirmed bugs

### 1. P1 — Older standalone values bypass newer cumulative revisions ? RESOLVED in Phase 2A.1

**Location:** `scripts/normalize_financials.py:132–140` (decision at line 134).

**Cause / impact:** Any available standalone observation wins before cumulative candidates are considered. A synthetic quarter with an older standalone OCF of 40, prior YTD of 30, and later revised current YTD of 90 normalizes to 40 without flagging the conflicting implied quarter of 60. This can silently retain superseded amounts and affect FCF.

**Minimal fix:** Compare compatible standalone and cumulative evidence on a consistent filing basis. Reject unresolved revision conflicts rather than silently preferring the older standalone observation; preserve the last valid publication.

**Verify:** Add the above revision case and an unchanged comparative filing case. Require either a reconciled result with traceable inputs or an explicit validation failure; ensure ordinary direct quarters still pass.

### 2. P1 — Incomplete runtime validation permits a blank application ? RESOLVED in Phase 2A.1

**Location:** `src/lib/financialData.ts:20`, `src/components/FinancialEvidence.tsx:9`; upstream gate: `scripts/validate_data.py:30`.

**Cause / impact:** Neither gate validates the source observation's `source_tag` as a string, although React renders it as text. Replacing one referenced tag with an object passes Python validation and the frontend parser, then raises React error #31. Browser reproduction left no main content or error alert. Other consumed metadata also relies on the unchecked type assertion at `financialData.ts:22`.

**Minimal fix:** Validate consumed metadata types, nullable fields, and references before accepting a dataset in both gates. A page error boundary would provide additional containment.

**Verify:** Serve HTTP 200 JSON with an object-valued source tag. Require a useful data-error state, not a blank page; require pipeline rejection before publication. Keep the valid snapshot test.

### 3. P2 — FCF lineage can reference itself or the wrong metrics ? RESOLVED in Phase 2A.1

**Location:** `scripts/validate_data.py:103–107`.

**Cause / impact:** The gate checks two existing parent IDs and matching issuer/dates, but not their metric identities or self-reference. Setting both component IDs to the FCF record's own ID passes validation. Arithmetic is checked separately, so an amount can be right while its asserted derivation is false and its source expansion is empty.

**Minimal fix:** Require distinct, non-self parents identifying the same-quarter OCF and cash CapEx records, in the documented order. Reject invalid dependency graphs.

**Verify:** Reject self-reference, duplicate parents, wrong metrics, and mismatched periods; accept the current snapshot and valid OCF-minus-CapEx lineage.

### 4. P2 — Numeric controls corrupt ordinary negative keyboard entry ? RESOLVED in Phase 2A.1

**Location:** `src/components/Controls.tsx:29–33`.

**Cause / impact:** A controlled input immediately clamps each edit and refuses empty intermediate text. In Chrome, selecting the growth value and typing `-15` results in `100`. Valid assumptions cannot reliably be entered with a keyboard, despite range-slider operation working.

**Minimal fix:** Keep a local text draft that permits empty and minus intermediate states; validate and commit on blur/Enter. Synchronize committed values with sliders, presets, and reset.

**Verify:** Use actual sequential keyboard events for negative values, positive values, clear, paste, Enter, blur, presets, and reset. Retain the portfolio allocation invariant of 100%.

## Potential risks — not current dataset errors

### 5. P1 — A refresh can erase previously verified observations ? RESOLVED in Phase 2A.1

**Location:** `scripts/refresh_financials.py:62–69`; completeness threshold: `scripts/validate_data.py:97`.

**Cause / impact:** Atomic publication protects against failed validation, but validation only evaluates the candidate. A copied snapshot with the latest MSFT CapEx and FCF replaced by explained nulls still passes because enough complete quarters remain. A partial source response could therefore replace known history with gaps.

**Minimal fix:** Compare overlapping periods against the previous valid dataset before replacement. Gate unexplained non-null-to-null regressions, allowing explicitly reviewed corrections and intentional rolling-window removals.

**Verify:** Publish such a regressed candidate to a temporary destination and assert rejection leaves the previous bytes unchanged. New genuinely missing periods and approved corrections should follow explicit policies.

### 6. P1 — Future Data Center definitions can be mixed silently ? RESOLVED in Phase 2A.1

**Location:** `scripts/refresh_financials.py:54`, `src/pages/CapitalFlow.tsx:83`.

**Cause / impact:** Records preserve `definition_version`, but the pipeline does not require comparable definitions and the UI hardcodes “FY2027 recast.” Today's populated series uses that definition consistently. A future manually entered disclosure under a different definition could be connected into the same line and mislabeled.

**Minimal fix:** Validate comparable definition versions within a displayed series, or explicitly segment incompatible observations. Derive the displayed definition and verification dates from the actual records.

**Verify:** Change one manual observation's definition version; require a validation failure or an explicitly separated series and accurate disclosure.

### 7. P2 — An incomplete stacked period can look like a cohort total ? RESOLVED in Phase 2A.1

**Location:** `src/pages/CapitalFlow.tsx:37`, `src/components/FinancialChart.tsx:24`.

**Cause / impact:** Individual missing values remain null, but other companies still contribute to a stacked area. Recharts' stack calculation coerces null to zero. If one selected company's CapEx becomes unavailable, the visible envelope can suggest a complete combined amount. The accessible table exposes N/A, but the chart lacks a period-specific completeness cue. Current hyperscaler CapEx coverage does not reproduce this gap.

**Minimal fix:** Mark incomplete stacked periods visibly or omit their combined stack; retain the individual evidence and N/A values.

**Verify:** Inject one missing selected-company quarter and confirm neither chart nor tooltip implies a complete cohort aggregate. Fully observed periods should remain unchanged.

### 8. P2 — Browser regression checks do not gate deployment ? RESOLVED in Phase 2A.1

**Location:** `.github/workflows/deploy.yml:53–63`.

**Cause / impact:** The workflow runs unit tests and builds, but skips the existing browser suite. Repository-subpath loading, navigation, responsive overflow, and real keyboard interactions could regress while deployment remains green. This is a coverage risk, not a demonstrated deployment failure.

**Minimal fix:** Install the browser required by `playwright.config.ts` and run the existing browser suite after building, before uploading the Pages artifact.

**Verify:** Run the workflow successfully, then demonstrate that an intentionally broken asset/JSON base path fails the browser gate.

## PRD gaps and future enhancements

These are unfinished final-product requirements, not failures to deliver approved Phase 2A. They do not authorize Phase 2B or Phase 3 work.

| Priority / location | Gap, impact, and minimal next step | Verification |
| --- | --- | --- |
| P1 — `.github/workflows/deploy.yml:3`; PRD line 270 | Only push/manual deployment exists; data will age without maintainer refreshes. Later add a separate scheduled/manual ingestion workflow using validated, regression-checked publication. Keep deployment of archived snapshots distinct from claims of freshness. | Exercise manual/scheduled refresh and a source failure; confirm last valid data and original timestamps survive. |
| P1 — `src/pages/MarketRisk.tsx:21`, `src/pages/Outlook.tsx:29` | Market series, risk outputs, and scenario models remain labeled previews/empty states. The remaining research questions cannot yet be answered quantitatively. Implement licensed data and tested models only in their approved later phases. | Check licensed coverage, golden calculation cases, missing inputs, and assumption provenance before enabling outputs. |
| P2 — `src/pages/CapitalFlow.tsx:84`, `src/pages/CapitalFlow.tsx:90`; PRD lines 100 and 110 | Capital Flow lacks the requested YoY/indexed views, FCF margin, and computed research findings. Add only evidence-backed metrics and explanations after agreeing scope. | Reconcile derived metrics to inputs; test zero/missing denominators and fiscal-period comparisons. |
| P2 — `data/manual/reconciliations.json:1`, `data/manual/nvidia_data_center.csv:2`; PRD lines 33 and 367 | One independent reconciliation per issuer meets Phase 2A's minimum, but the PRD asks for two. Data Center has 11 verified observations, below the preferred 3–5 years. Add a second reconciliation and extend only source-verified, definition-compatible history; retain documented gaps. | Independently reconcile the added periods, units, dates, and definition changes; never fill gaps with estimates. |

## Architecture, deployment, and verification assessment

Page components, shared controls/charts, and the abortable shared data-loading hook are appropriate for this static application. Native disclosure controls, chart data tables, focus styling, and reduced-motion support provide a useful accessibility foundation. Portfolio controls preserve a 100% long-only allocation. No broad state-management or infrastructure rewrite is needed.

The pipeline preserves USD source observations, fiscal dates, derivation inputs, and missing-value explanations. Existing CapEx definition differences and gaps are disclosed. The revision and validation holes above warrant focused fixes rather than replacing the pipeline.

Pages uses the correct `/AI_Money_Flow/` base, hash navigation, and base-aware JSON fetch. `npm ci` uses the committed lockfile; action revisions are pinned, checkout credentials are not persisted, and deployment permissions are scoped to the deploy job. Runtime versions and the hosted runner still float within configured versions, so builds are reproducible from the lockfile rather than hermetically identical. No exposed secrets or tracked dependency/build directories were found in the inspected tree. Dependency audit reported zero known vulnerabilities; this is not a security certification.

Verification passed: production build; 17 Python tests; 19 frontend tests; lint; financial snapshot validation; and the 12-test Chrome browser suite at mobile, tablet, and desktop widths. Additional in-memory probes reproduced findings 1–5; finding 6 is a future definition-change risk and finding 7 follows the current null/stack handling. Existing smoke checks passing do not cover the malformed metadata or sequential negative-input cases. No financial ingestion was rerun, no independent re-audit of every filing was performed, and full screen-reader/Safari/Firefox conformance was not assessed.

**Original review scope:** Review only. The separately approved Phase 2A.1 hardening changes are recorded below; Phase 2B/3 remain deferred.


## Phase 2A.1 resolution record ? November 27, 2026

All eight findings are resolved. Original descriptions and locations above are retained as historical evidence; current implementation locations and regression coverage follow.

| Finding | Resolution / current files | Regression evidence |
| --- | --- | --- |
| 1 | `scripts/normalize_financials.py`: newer cumulative evidence is compared against an older standalone quarter; conflicts abort normalization. A direct quarter in the latest filing remains authoritative over same-filing subtraction of separately rounded tables. | Old direct/new YTD conflict; unchanged comparative; matched revised direct; later prior-YTD revision; latest direct versus same-filing rounded subtraction. |
| 2 | `scripts/validate_data.py` and `src/lib/financialData.ts`: consumed text/date/timestamp fields and references are validated before acceptance. Existing loader catches parser rejection and renders the data error while preserving navigation. | Python/frontend malformed-metadata mutations; HTTP 200 malformed-source browser response produces an alert and no React page error. |
| 3 | Both boundaries require distinct OCF-then-CapEx FCF parents with matching issuer/period; source and normalized ID namespaces cannot overlap. Null FCF records are checked too. | Self, duplicate, wrong metric/period/order and missing-parent cases; current snapshot remains accepted. |
| 4 | `src/components/Controls.tsx`: local numeric drafts commit on Enter/blur; empty/invalid drafts revert, Escape cancels, range/preset/reset synchronize committed values. | Real Chrome sequential `-15`, empty draft, clamping, cancel, untouched focus, presets/reset and portfolio total. |
| 5 | `scripts/refresh_financials.py`: compare the validated candidate to the previous valid snapshot before any output write. Reject lost values and missing records inside retained coverage; allow older-window rolloff. | Null regression and omitted latest disclosure leave previous bytes untouched; known gaps and explicit window rolloff succeed. |
| 6 | Manual CSV attachment, Python dataset gate, and frontend boundary reject mixed/missing populated definition versions. `src/pages/CapitalFlow.tsx` displays actual definitions and verification dates. | Incompatible CSV/snapshot versions fail; UI test uses different valid disclosure metadata and checks the rendered text. |
| 7 | `src/lib/chartData.ts` and `src/components/FinancialChart.tsx`: withhold every selected series at an incomplete stacked date, disclose missing companies/dates, retain original individual table values. | Pure data-preparation test plus injected-gap browser test; selected-company changes restore valid individual series. |
| 8 | `.github/workflows/deploy.yml`: install Chrome and run Playwright after build and before artifact upload. Browser gate checks repository-prefixed JS/CSS responses and MIME types. | Workflow ordering gate, normal subpath/browser suite, and an intentionally broken base-path response that the asset assertion rejects. |

No waiver switch bypasses the publication regression gate. A legitimate withdrawal of previously verified data requires a reviewed data migration; it cannot be silently accepted by routine refresh. Revision conflicts likewise require filing reconciliation, not an automatic guess. These are deliberate fail-closed limits. Original PRD gaps remain deferred.


Phase 2A.1 final local verification: **27 Python tests, 23 frontend tests, and 16 Chrome browser checks passed**. ESLint, strict TypeScript/production build, financial-data validation and diff whitespace checks passed. The browser suite covers 375/768/1440px layouts and deliberately verifies rejection of a broken asset base path. No credential patterns or forbidden tracked dependency/build/environment artifacts were found in the changed-file scan.

Offline replay of the exact SEC caches reproduced every normalized record, original source observation, and dataset version `c1357aa147de243a`. `public/data/financials.json` is byte-identical to commit `d198342` and `dist/data/financials.json`; SHA-256: `c90656edbba224b407e45dd314ba1daf423b47bff348a86f6e449632d78b7f22`. No financial value, source timestamp, styling file, routing rule or Vite base path changed. CI execution will be checked after the authorized push; these counts describe local verification.

## Phase 2B.1 follow-up

The approved rates foundation now adds an independent DGS3MO snapshot, source/metadata/freshness validation, failed-publication preservation, proposed equity contracts and licensing evidence. All eight Phase 2A.1 findings remain resolved; the original final-product gaps are still distinct from this foundation. Production equity licensing, Market Risk calculations, daily-rate alignment/conversion, scheduling and Outlook remain deferred. See `docs/MARKET_DATA_FEASIBILITY.md` and `IMPLEMENTATION_PLAN.md` for verified coverage, test results and remaining gates. Capital Flow financial data and runtime UI assets are unchanged.

## Phase 3A follow-up

After Phase 2B.1 commit/deployment success, the separately approved Outlook iteration closes the earlier Outlook-placeholder gap. Four-quarter historical aggregation, effective quarterly growth/discount conversion, quarter-end FCF PV, local sensitivity, source disclosures and real control-driven results are implemented and tested. The newer Data Center period is excluded. Original source financial values remain unchanged. Market Risk licensing/models, scheduling and broader final-PRD gaps remain open. See `docs/outlook-methodology.md` and the Phase 3A implementation record; this is not a new full-repository review or authorization for additional phases.

## Phase 3B follow-up

The separately authorized Market Risk iteration now implements tested statistical/portfolio functions, aligned risk-free-rate conversion and three-asset frontier/maximum-Sharpe solvers. The simulator consumes validated analysis, while production has no authorized price input and keeps all financial results unavailable. Fictional chart paths were removed from the production Market Risk view. Synthetic numerical tests are isolated and labeled; source SEC/FRED data, Capital Flow and Outlook models are unchanged. Licensing, actual provider/calendar/event reconciliation, vintage availability, scheduling and wider final-PRD work remain open. See `docs/market-risk-methodology.md`; this is not Phase 3B acceptance or permission to publish restricted data.
