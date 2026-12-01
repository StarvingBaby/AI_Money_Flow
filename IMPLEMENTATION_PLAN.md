# AI Money Flow — Implementation Plan

Phase 0 planning baseline: November 26, 2026 (America/New_York). Deadline from PRD: December 13, 2026. Status: **Phase 4A deployed; Phase 4B research lenses and financial interpretations implemented; financial/UI acceptance PASS, release authorized. Production equity ingestion and published Market Risk results remain licensing-blocked.**

## 1. Inspection and scope decisions

Read all 15 sections of `AI_Money_Flow_Codex_PRD.md` and inspected `design-references/capital.png`, `risk.png`, and `outlook.png`. The repository contains those inputs and Git metadata; no application, dependency manifests, workflows, datasets, or repository AGENTS.md were found. The instructor's `Final Project.pdf` is absent, so assignment requirements are taken from the PRD rather than independently verified. Git status could not be established because Git rejected repository ownership; `.git/config` contains no remote. No Git configuration was changed.

The owner's Phase 0-only instruction supersedes the PRD's request to start scaffolding in M0. This iteration creates only this document and `DATA_SOURCE_PLAN.md`. Later phases remain sequential.

Use three primary views: Capital Flow, Market Risk, Outlook. Sources and methodology belong in expandable sections/a shared drawer. Track NVDA, MSFT, Alphabet, and META; market instruments are NVDA, SOXX, SPY. Alphabet is one issuer, not two observations for GOOG and GOOGL.

### Visual translation and reference conflicts

Adopt warm paper `#F5F0E6`, ink headlines, vermilion `#B3262D`, steel blue `#7791AD`, thin rules, square controls, editorial serif headlines, readable body text, and tabular numerals. Use a responsive research-column layout that stacks on mobile. Distinguish series with labels and line patterns as well as color.

Keep the references' typography, spacing, grid, segmented controls, sliders, and expandable equations. Their figures, takeaways, dates, chart shapes, and forecasts are not evidence and must not be transcribed as financial facts. Specific deviations:

- Exclude Amazon, extra primary navigation, video CTAs, compare-pin functionality, and decorative hero imagery from V1.
- Replace literal payment arrows with an explicitly conceptual relationship diagram. Highlighting a relationship must not imply a disclosed payment amount or proven causation.
- Phase 3A supersedes the earlier annual-lump convention: Outlook starts with TTM/4 quarterly revenue, converts effective annual growth and discount assumptions to quarterly equivalents, and discounts four quarter-end FCFs. Do not reproduce the reference's market-cap yield or label the assumed discount rate an estimated WACC.
- A risk-return scatter is required; an optimized efficient frontier is optional and must not be drawn decoratively.

## 2. Minimal architecture

React + TypeScript + Vite + Recharts renders static JSON. Python with pandas/NumPy fetches, normalizes, validates, and calculates reference statistics. GitHub Actions refreshes datasets and deploys the static build to GitHub Pages. No server, database, accounts, or browser-held API keys.

Proposed layout, to create incrementally after approval:

```text
README.md
IMPLEMENTATION_PLAN.md
DATA_SOURCE_PLAN.md
design-references/                 existing visual inputs
docs/
  methodology.md                  formulas, periods, limitations
  data_audit.md                   reconciliation evidence and license decision
src/
  pages/                          CapitalFlow, MarketRisk, Outlook
  components/                     charts, controls, disclosures, data states
  lib/                            pure quant/scenario functions, dataset loader
  types/                          canonical dataset contracts
  styles/                         design tokens and responsive layout
public/data/
  manifest.json                   schema/dataset version, hashes, freshness
  <dataset-version>/              coherent financial/market/rates/baseline JSON
scripts/
  sources/                        SEC, IR, FRED, replaceable prices adapter
  config/                         issuer/tag mappings, source policies
  normalize_financials.py
  calculate_metrics.py
  validate_data.py
  refresh_data.py                  single orchestration entry point
data/manual/                      source-cited NVIDIA disclosures if needed
tests/
  python/                         accounting, quality and reference quant tests
  frontend/                       pure functions and critical interactions
.github/workflows/
  refresh-data.yml
  deploy.yml
```

Use hash navigation to avoid Pages deep-link rewrites, and derive asset URLs from Vite's configured base. Resolve the repository name before deployment. Vite documents the project-site base-path requirement in its [static deployment guide](https://vite.dev/guide/static-deploy.html#github-pages).

Python owns source normalization and reference statistics; TypeScript owns immediate range, portfolio, and scenario interactions. Publish aligned daily observations and baseline metadata, not just fixed summary statistics. Both languages consume tiny shared synthetic golden fixtures for numerical agreement. Statistical helpers remain independent of React; use Vitest for TypeScript and pytest for Python, without introducing a general modeling framework.

For versioning, retain compact validated public snapshots in Git only where source terms permit. Raw restricted responses stay out of Git and public artifacts. Stage each candidate snapshot, validate all files, then publish a manifest referencing that version. A failed fetch/validation never replaces the last good snapshot. A first run without valid data publishes explicit unavailable states, not invented fallback numbers.

Use a manual/scheduled refresh workflow that validates and commits permitted changed datasets, then explicitly invokes the reusable build/deploy workflow. Do not depend on a bot commit triggering another workflow. A normal code push also runs checks and deployment. Add concurrency protection and least-privilege job permissions; failed builds/deployments leave the existing Pages release intact.

## 3. Decisions, ambiguities, and risks

| Issue | Proposed V1 decision / next evidence needed | Priority |
|---|---|---|
| Public market-data license and budget | No provider selected. Obtain written terms covering public JSON downloads, charts and derived series; assess institutional access first. See data plan. | Launch blocker for full Market Risk |
| Funding origin is broader than OCF | Present OCF/CapEx as internal cash-generation coverage, not a tracing of debt/equity financing. Explain fungibility of cash; detailed debt/equity flow accounting requires additional scope. | P0 interpretation |
| Fiscal versus calendar quarters | Calendar-quarter-end buckets for hyperscalers where validated; NVDA remains on exact fiscal dates. Never interpolate or silently relabel NVDA observations. | P0 |
| CapEx definitions | Cash PPE purchases only for cross-company comparisons; disclose excluded finance leases and other noncash additions. | P0 |
| NVIDIA disclosure taxonomy | Data Center is a market disclosure, not synonymous with Compute & Networking. Audit definition changes; do not splice incompatible histories. | P0 |
| History target | Target 20 standalone quarters, minimum 12 where verified; 3 years of daily prices plus prior close. Disclose shorter history and disable unsupported selectors. | P0 |
| Scenario boundaries | Proposed annual growth -50% to +100%, FCF margin -20% to 80%, discount rate 0% to 30%; these are UI assumptions, not credible forecast bounds. Confirm in Phase 3 review. | P0 |
| Preset assumptions | Use documented illustrative presets with explicit labels, not inferred company guidance. Approve values during Phase 3; no numeric forecast claims in Phase 1. | P0 |
| Sharpe convention | Daily excess-return mean annualized over portfolio return volatility; use same date-aligned risk-free vector for all portfolios. | P0 |
| Rebalancing | Static weights applied to each aligned daily return imply daily rebalancing for any modeled path; no costs or leverage. | P0 |
| GitHub configuration | Remote, Pages settings, default branch, Actions permissions and source credentials remain unconfigured/unverified. Resolve ownership error through an authorized workspace configuration repair. | Before deployment |
| Deadline and workload | Dates below assume prompt approval and regular work. Cut optional features before data rigor; do not declare a reduced release fully PRD compliant. | P0 |

No paid subscription, external publication, or credential is needed for Phase 0. The owner must decide provider spend/entitlements before licensed ingestion. Lack of a price license does not block the UI prototype or official-statement work; it does block claiming a complete three-page research product.

## 4. Roadmap and testable gates

Dates are targets, not automatic authorization. The owner authorized Phases 0, 1 and 2A (SEC financial integration only). Market/rates/Outlook integration, Phase 2B, Phase 3 and deployment remain unauthorized.

| Phase / target | Deliverables and priorities | Exit acceptance criteria |
|---|---|---|
| 0 — Nov 26 | P0 repository review, feasibility, architecture, plans | Both planning documents written; uncertainties and source limits explicit; no app scaffolding or ETL implementation |
| 1 — Nov 27–29, after approval | P0 design system and UI prototype; early source-audit gate | Scope below accepted; build/typecheck passes; three-view shell and reusable controls work; mobile/keyboard states reviewed; no purported financial results |
| 2 — Nov 30–Dec 4 | P0 ingestion, accounting normalization, versioned JSON, pipeline quality tests | Four issuers audited; >=2 quarters per issuer reconcile OCF and cash CapEx to filings; NVIDIA revenue reconciled; YTD/Q4/restatement tests pass; permitted price history/actions verified or blocker explicitly remains; failed refresh preserves good data |
| 3 — Dec 5–9 | P0 verified quantitative models and real interactive research | Capital Flow company/metric/history controls and conceptual highlights; consistent date-range performance and portfolio metrics; Bull/Base/Bear, bounded assumptions, reset and sensitivity; source-backed findings; golden tests pass |
| 4 — Dec 10–12 | P0 integrated QA, docs, Pages and self-update proof | All numerical/data/UI gates below pass; public deep links and reload work; manual refresh plus observed scheduled run verified; source freshness visible; documentation complete |
| Delivery — Dec 13 | Final review and submission | Public URL verified and limitations disclosed; obtain shadow-grade feedback earlier than final 24h if available |

### Phase 1 exact scope

1. Establish React/TypeScript/Vite, Recharts, minimal scripts, and TypeScript test tooling. Select compatible dependency/runtime versions at implementation time and lock them.
2. Before polished chart work, produce a small read-only `docs/data_audit.md`: inspect actual SEC records for each issuer's core tags, locate official NVIDIA disclosures, and record the market-license gate. This is a feasibility audit; production adapters, backfills and scheduled ETL remain Phase 2. If auditing fails, continue layout/control work with unavailable states and leave chart approval pending.
3. Implement design tokens, typography, thin-rule grids, shared header, three hash-routed view shells and a methodology drawer. Avoid financial fact claims in introductory copy.
4. Prototype company toggles, metric segments, historical-range segments, constrained portfolio controls, scenario selectors, labeled numeric/slider controls, and expandable source/formula notes. Phase 1 validates interaction state only; real financial calculations arrive in Phase 3.
5. Provide loading, empty, missing, stale, and error presentations with no timestamp pretending to be a successful data refresh. Prefer empty chart frames; any synthetic visual fixture must carry a persistent “Illustrative UI fixture — not financial data” label and stay outside production data and research summaries.
6. Review at approximately 375px, 768px and 1440px; check no horizontal page overflow, visible focus, keyboard control operation, touch access to chart equivalents and reduced-motion behavior. Provide a tabular/text alternative to essential chart information.
7. Run build/typecheck and focused tests for constrained input behavior. Record visual review and known limitations. Deliver a local prototype for review; no production data refresh or public launch in this phase.

Phase 1 excludes production data ingestion, historical backfills, financial analytics, final research takeaways, efficient-frontier optimization, deployment publication and new infrastructure. Stop for owner review before Phase 2.

### Phase 2 and 3 numerical/data gates

- Known-array simple/log returns, compounding, arithmetic mean versus CAGR; sample variance/covariance (`ddof=1`), annualization 252, beta and correlation on common valid dates.
- Covariance symmetry and positive semidefiniteness within tolerance; weighted-return variance matches matrix variance; materially negative variance raises a data/model error.
- Sharpe uses a consistent excess-return numerator and declared volatility denominator; zero-volatility/insufficient observations return unavailable with reasons.
- Standalone quarters: Q1=YTD Q1, Q2=YTD Q2-Q1, Q3=YTD Q3-Q2, Q4=FY-YTD Q3; reject incompatible years, scopes and restatement bases.
- Positive spending convention, FCF=OCF-cash CapEx, matched-period ratios, four-quarter TTM continuity, missing denominators and provenance lineage.
- Portfolio 0–100%, sum exactly 10,000 basis points; first weight changes clamp the second if needed, third is remainder. Equal-weight comparison may use exact thirds internally. Defaults 30/30/40 are illustrative.
- Scenario identities from a known baseline; bounds, reset, invalid inputs and sensitivity recomputation; Phase 3A PV sums four quarter-end FCFs discounted at the equivalent quarterly rate, not a year-end lump sum or company value.
- Provider corporate-action adjustment validated around a split and an ETF distribution using independent official event evidence. No silently missing instrument, forward-filled equity prices, or fake total-return labels.

### Phase 4 release gate

Every chart has units, exact dates, provenance, as-of information, source links, an accessible alternative, and qualified analytical commentary. Each page has 2–4 computed evidence-driven findings or an explicit insufficient-data statement. A failed refresh/deploy test preserves the existing published release. Check no secrets in Git/build, missing data files, invalid JSON numbers or broken routes. Verify browser behavior on mobile/desktop, keyboard access, contrast and reduced motion. README covers setup, refresh, deployment, limitations; methodology documents every formula and source mapping.

Schedule away from the top of the hour, provisionally daily at 07:23 UTC, plus manual dispatch. GitHub schedules are best-effort, run from the default branch, and can be disabled for inactive public repositories; document monitoring/manual recovery and do not promise an exact refresh time. See [GitHub workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

## 5. Priorities and stop conditions

P0: accounting accuracy, permitted sources, provenance, meaningful interactions, self-update reliability, accessible reading, numerical tests. P1: lag exploration and sampled feasible portfolios/frontier only after verification. P2: shareable scenarios and optional visual polish.

Cut P2, lag exploration, frontier, then optional metrics. Keep data lineage, validation, three research questions and honest limitations. If licensed prices cannot be obtained, propose an explicitly reduced release with Market Risk unavailable, or an institutionally permitted alternative; owner approval is required to change the required scope. Never silently switch to unauthorized data or claim that a blank risk page meets the full acceptance criteria.

Phase 0 validation: inspected inputs and official documentation; no ingestion, formula implementation, build, live API credential test, reconciliation audit or deployment was performed. The next action is owner approval of Phase 1.

## 6. Phase 1 implementation record

Completed November 26, 2026 (America/New_York), following explicit approval of Phase 1. The owner's later request for subtle glassmorphism supersedes the earlier blanket avoidance: restrained translucency/backdrop blur is limited to segmented controls, numeric controls, help popovers, the sources dialog and Outlook results panel. The paper background, ink typography, fine rules and editorial grids remain dominant.

### Completed scope

- React 19 / TypeScript / Vite / Recharts project with npm lockfile, reusable components, CSS tokens, ESLint, Vitest/Testing Library and Playwright smoke tests.
- Three hash-routed views with active navigation, document titles, route focus handling, direct-route reload support and relative assets suitable for a Pages project subpath.
- Capital Flow: editorial question, interactive conceptual relationship diagram, company toggles, metric and period controls, two preview chart areas, accessible fixture tables, source/freshness disclosures and expandable methodology. Ratio selection shows unavailable values rather than fabricating financial calculations.
- Market Risk: labeled chart preview, period and series controls, unavailable risk-statistics table, constrained allocation inputs with SPY remainder, reset, empty frontier area and metric explanations.
- Outlook: illustrative Bull/Base/Bear presets, bounded sliders/numeric inputs, custom-state feedback, reset, baseline-dependent empty visualization/results and future formula explanations. No forecast functions execute.
- Shared sources modal, provenance legend, native metric-help popovers, simulated data-state presentations, keyboard focus, reduced motion, responsive mobile/tablet/desktop grids and readable text sizing.
- `src/fixtures/preview.ts` isolates synthetic shapes using fictional periods/arbitrary units; every preview chart visibly says “Illustrative Data — UI Preview.” No production datasets or investment conclusions exist.
- README documents local setup, test commands, state behavior, Pages path strategy and intentionally deferred work.

### Source audit and remaining gates

Read-only companyfacts access was attempted for all four issuers through the web tool; all four were inaccessible through that tool. This is not evidence of an SEC outage. The available official Microsoft IR page supports a candidate PPE tag, but full per-issuer mappings, historical coverage, definition continuity and numerical reconciliations remain unverified. `docs/data_audit.md` records evidence and limitations. **Real-data chart approval remains pending.** The authorized fallback is a clearly labeled fixture/unavailable prototype; production source ingestion remains Phase 2.

Market redistribution licensing, SEC/FRED/provider configuration, NVIDIA Data Center continuity and manual-verification procedure remain unresolved. GitHub remote/Pages/Actions setup also remains deferred. No paid provider, backend, database, production ingestion, financial model, refresh workflow or deployment has been introduced.

### Verification

- `npm run build`: production build and strict TypeScript checks pass; chart library split into its own bundle.
- `npm run lint`: pass.
- `npm test`: 12 tests pass, covering navigation, disclosures, selection, all-series-off recovery, methodology state, dialog controls, scenario editing/reset and allocation invariants across 14,641 sequential input pairs.
- `npm run test:browser`: **11 passed (12.2s), clean exit** using local Chrome against the final production build. Covers each view at 375/768/1440px, no horizontal overflow, chart SVG dimensions, project-subpath reloads, actual keyboard sliders, native dialog Escape/focus restoration, help-popover dismissal, reduced motion and accessible tables. Sandbox runs passed their UI assertions but hung during Windows process cleanup; the final approved run completed cleanup successfully.
- Screenshots are generated in ignored `artifacts/`; visual review includes the Capital Flow desktop/mobile layouts, Market Risk tablet and Outlook mobile. Browser-control connector was unavailable; Playwright uses locally installed Chrome instead.
- Source scan found no credentials/API keys in frontend/config source; no `.env` files or production financial datasets are created. External network requests are limited to optional Google Fonts with local font fallbacks; no financial APIs are called by the prototype.

Stop at Phase 1 review. Next proposed phase is validated ingestion and JSON contracts, only after owner approval; no Phase 2/3 work is authorized by completion of this prototype.

## 7. Phase 2A implementation record — November 27, 2026

The owner approved the visual design and specifically authorized a real SEC financial pipeline and Capital Flow integration. Historical Phase 0/1 notes above remain the record of those phases; this section supersedes their pending-source status.

### Completed

- Live SEC Company Facts downloads for all four issuers using a contact-bearing User-Agent supplied only in process configuration, conservative throttling, bounded retries and explicit raw caching. No contact information is stored in source code or public JSON.
- Per-issuer actual XBRL mappings, including NVIDIA `Revenues` and `PaymentsToAcquireProductiveAssets`; exact USD amounts and original observation metadata retained.
- Standalone duration selection and YTD/Q4 subtraction across fiscal calendars, duplicate-frame handling, latest-filing selection, strict same-concept derivation and rejection of incompatible restatement bases.
- Calculated FCF and lineage to OCF/cash CapEx; matched-period capital-intensity/cash-coverage accounting ratios in the UI. No portfolio, risk, or forecast models.
- A source-cited manual NVIDIA Data Center CSV from the official FY2027 recast revenue table, with eleven entries, exact fiscal dates, separate date-evidence links, publication dates and manual verification timestamps. No automated PDF extraction is claimed.
- A single atomic, versioned `public/data/financials.json` snapshot. Schema/dataset version, coverage, warnings, source observations, normalization inputs and reconciliation evidence travel together; no separate manifest can become inconsistent. This is the minimal Phase 2A refinement of the earlier multi-file proposal.
- Capital Flow now reads real static JSON; its preview-fixture dependency and illustrative-data controls are removed. Exact-period source tables, accessible chart tables, loading/error/empty/stale states and local company/metric/history controls are connected. Approved visual design and glass controls preserved.
- Original-document reconciliation of one period per company, as required by Phase 2A; the broader two-period-per-company final-release gate remains open.
- Updated README, methodology, source audit and data-source plan.

### Actual coverage and remaining issues

MSFT/Alphabet/META each have 20 quarter periods (2021-12-31 through 2026-09-30). NVIDIA consolidated statements have 19 (2022-01-30 through 2026-07-26). Data Center has 11 manually verified disclosures (2024-04-28 through 2026-10-25). Full audit: `docs/data_audit.md`.

NVIDIA cash CapEx and FCF are null for three 2022 quarters; Alphabet revenue is null for 2023 Q4 because an incompatible tag chain is not silently spliced. NVIDIA cash investment includes intangible purchases and is labeled as a comparability exception. The Data Center disclosure is newer than the fetched SEC consolidated coverage; dates remain separate. Data Center history is shorter than the desired 3–5 years. No gap is invented or replaced with zero.

### Runtime and verification

The installed Python is MinGW 3.10, with no compatible pandas/NumPy wheels. Phase 2A therefore uses Python standard-library JSON/date/CSV handling, exact integer-dollar arithmetic and `unittest`, avoiding a second runtime or source compilation for a small accounting dataset. `requirements.txt` documents this scoped exception. pandas/NumPy can be introduced for later market statistics when a compatible runtime is chosen.

Final verification: **17 Python tests, 19 frontend tests, and 12 Chrome browser tests pass** (final browser run: 20.4 seconds, clean exit). `python -m scripts.validate_data`, strict TypeScript/production build, and ESLint also pass. Tests include YTD/Q4, actual-period reconciliation, missing/duplicate periods, units, FCF arithmetic, stale/unavailable source handling and preservation of previously published bytes. Browser regression includes the Pages project subpath and 375/768/1440px layouts. The final desktop chart screenshot was reviewed after correcting clipped date labels; exact available windows are visible. Offline regeneration into an ignored artifact matched the published snapshot exactly except `generated_at`, including dataset version `c1357aa147de243a`. A source scan found no supplied SEC contact address or credential patterns in frontend, pipeline source or public data. The official NVIDIA PDF's text table was accessible, but its screenshot renderer was unavailable; no rendered-PDF visual verification or automated segment extraction is claimed.

SEC/FRED credentials or market data are not sent to the browser. Phase 2B, Market Risk/Outlook data integration, scheduled Actions and production deployment remain deferred. Stop after this phase for review.

## 8. Authorized public preview deployment — November 27, 2026

The owner separately authorized GitHub Pages deployment of the existing Phase 2A application, including committing/pushing deployment changes. This does not authorize Phase 2B or Phase 3. Inspected branch/default branch: `master`; remote: `https://github.com/StarvingBaby/AI_Money_Flow.git`. Repository is public and Pages is already configured with the GitHub Actions (`workflow`) source.

`.github/workflows/deploy.yml` validates the supplied financial snapshot and builds on pushes to `master` or manual dispatch, uploads only `dist/`, then deploys through the `github-pages` environment. Official action revisions are pinned to SHAs verified against their published version tags. Build permission is `contents: read`; deployment permissions are `pages: write` and `id-token: write`. Builds preserve the approved JSON byte-for-byte and never fetch financial data or change source timestamps. Archived-data validation waives only source-check age, with the existing UI freshness notice retained.

Vite base is explicitly `/AI_Money_Flow/`, matching the actual repository. Existing hash routes and BASE_URL-prefixed JSON requests/download links work beneath that path. Expected URL: `https://starvingbaby.github.io/AI_Money_Flow/`. README documents deployment, settings, recovery, permissions and repository-renaming considerations.

Pre-push verification passed: production build/typecheck, lint, 19 frontend tests, 17 Python tests, financial-data validation, workflow YAML/permission/action-reference checks, byte-identical packaged JSON, and 12 browser checks at the repository subpath (375/768/1440px, direct-route reloads, charts, JSON and error states). No design or financial-data changes are included in this deployment configuration.


## 9. Phase 2A.1 ? Reliability hardening (November 27, 2026)

The owner approved fixes for all eight CODE_REVIEW findings and a commit/push after successful checks. The static architecture, Swiss Financial Editorial styling, glass interactions, Pages base path and existing financial observations are preserved.

Completed:

- Compare newer cumulative revisions against older direct quarters; reject conflicts rather than silently selecting an obsolete value. Retain latest-filing direct disclosures over same-filing rounded subtraction.
- Validate rendered metadata and financial references at Python and browser boundaries; malformed JSON retains the useful data-error state and navigation.
- Require exactly one OCF and one cash CapEx parent for all FCF records, with distinct IDs, matching periods and disjoint raw-source IDs.
- Reject publication that loses verified values/records within retained coverage before writing; permit explicit older-window rolloff and already documented gaps.
- Require compatible populated Data Center definition versions at CSV, dataset and frontend gates; derive UI disclosure metadata from actual observations.
- Support numeric input drafts, sequential negative entry, Enter/blur commit, Escape cancel, clamping and deterministic resets without altering unedited presets.
- Withhold incomplete cohort stacks, explicitly identify missing companies/dates, and preserve individual reported values in the accessible table.
- Install Chrome and run the browser regression suite in deployment CI before artifact upload; assert JS/CSS repository paths and MIME types, including a broken-base negative probe.

Regression cases cover each finding. Verification results and unchanged-snapshot evidence are recorded at completion below. No source correction, ingestion, financial modeling, scheduled refresh or Phase 2B/3 feature is included. Final-PRD gaps (market licensing/models, second reconciliation per issuer, longer compatible Data Center history, computed research findings and scheduling) remain open.


Phase 2A.1 final local verification: **27 Python tests, 23 frontend tests, and 16 Chrome browser checks passed**. ESLint, strict TypeScript/production build, financial-data validation and diff whitespace checks passed. The browser suite covers 375/768/1440px layouts and deliberately verifies rejection of a broken asset base path. No credential patterns or forbidden tracked dependency/build/environment artifacts were found in the changed-file scan.

Offline replay of the exact SEC caches reproduced every normalized record, original source observation, and dataset version `c1357aa147de243a`. `public/data/financials.json` is byte-identical to commit `d198342` and `dist/data/financials.json`; SHA-256: `c90656edbba224b407e45dd314ba1daf423b47bff348a86f6e449632d78b7f22`. No financial value, source timestamp, styling file, routing rule or Vite base path changed. CI execution will be checked after the authorized push; these counts describe local verification.

## 10. Phase 2B.1 — Rates pipeline and market-data feasibility

Authorized November 27, 2026: FRED DGS3MO ingestion, source/rights investigation, future market-data contracts, fixtures, tests and documentation only. No production equity ingestion, research model, UI redesign, scheduled refresh, new infrastructure or purchase is authorized.

Milestones completed:

1. Verify official DGS3MO source, units/basis and series-specific citation/rights; implement keyless CSV and optional environment-key API transport with bounded retries, source checksums and safe error messages.
2. Normalize raw annual quotes and missing markers to an explicit calendar without interpolation. Validate metadata, dates, units, range, freshness and original values; atomically publish separately from financials, rejecting loss/rollback of known observations. Default history is three years plus an initial buffer. Offline replay is explicit and age-preserving.
3. Produce `public/data/rates.json`: request 2023-11-20 to 2026-11-27, **752 reported quotes**, 35 source-missing markers and 317 absent source dates. Latest quote: 2026-11-24; version `bf86cbfaaa80bfef`. The initial live download used curl because local MinGW urllib reads timed out. API transport is simulated-test verified but live unverified without a key.
4. Define matching Python/TypeScript rates and future price/adjustment/source/rights contracts, with Python release gates and a dormant TypeScript price validator. Shared synthetic fixtures remain exclusively under `tests/fixtures/`; their publication as real equity data is rejected.
5. Compare Tiingo, Alpha Vantage, EODHD and institutional licensing using official documentation. Record technical coverage assumptions, adjusted-price methodology, costs/limits, licensing distinctions and unresolved attribution/export rights in `docs/MARKET_DATA_FEASIBILITY.md`. No account, subscription, provider contact or equity-price fetch occurred.
6. Add archived rates validation and byte-identical packaging checks to the existing deployment gate; deployment still performs no ingestion. No scheduled rates workflow or frontend rates consumer is introduced.

Acceptance: source-traceable real rates; missing dates remain null; source failures/invalid candidates preserve prior output; fixture/rights/action/gap tests pass; all existing checks pass; financial JSON and frontend design unchanged. Verification results are appended after the final run.

Remaining gates: written public chart, downloadable JSON and derived-series rights; authenticated NVDA/SOXX/SPY coverage and corporate-action reconciliation; actual exchange-session calendar; a runtime rates boundary before future UI consumption; daily-rate alignment/conversion tests in the approved model phase; separate approval for scheduling, production equity ingestion and quantitative models. FRED CSV export schema stability and local urllib TLS behavior are documented operational limits. Stop after Phase 2B.1 for owner review; no commit/push or deployment is performed in this iteration.

Final Phase 2B.1 verification: **43 Python tests, 26 frontend tests and 16 Chrome browser checks pass**. ESLint, TypeScript/production build, financial validation, rates validation and whitespace checks pass. Offline rates replay matches observations, source metadata and content version; only `generated_at` differs. Both financial/rates JSON files are packaged byte-for-byte in `dist/`. Financial JSON is unchanged against approved HEAD, SHA-256 `c90656edbba224b407e45dd314ba1daf423b47bff348a86f6e449632d78b7f22`. Frontend JS/CSS asset hashes remain unchanged. The public-file scan found no credential-bearing request URLs or secret patterns, and runtime source imports no test fixtures. GitHub-hosted execution of the updated workflow and live authenticated FRED API transport are not verified in this local-only iteration.

## 11. Phase 3A — NVIDIA Outlook quarterly scenarios

Prerequisite satisfied before implementation: Phase 2B.1 committed/pushed as `557a391`; [GitHub Actions build and Pages deployment](https://github.com/StarvingBaby/AI_Money_Flow/actions/runs/45957739609) completed successfully. Local checks also passed before that commit. This supersedes the prior record's local-only deployment status. The owner then authorized Outlook only, explicitly requiring quarterly compounding/discounting instead of the original PRD's annual-lump formula.

Completed:

- Pure baseline selection, effective-rate conversion, four-quarter projection and one-at-a-time sensitivity functions in `src/lib/outlook.ts`, separate from React.
- Validate four consecutive standalone consolidated quarters, matching dates/fiscal labels/units, complete safe-integer money, and FCF arithmetic. Preserve original record references. If newer quarters are incomplete, identify the older latest complete window explicitly; if none exists, withhold outputs. Exclude Data Center records entirely.
- Initial baseline: FY2026 Q3/Q4 and FY2027 Q1/Q2, 2025-07-28 to 2026-07-26. Revenue $302.969bn; OCF $134.360bn; cash CapEx $7.354bn; FCF $127.006bn; historical margin 41.920460509161%.
- Start quarterly revenue at TTM/4. Convert annual run-rate growth via `(1+g)^(1/4)-1`; use a constant illustrative FCF margin. Convert effective annual discount separately via `(1+r)^(1/4)-1`, discounting q=1…4 at quarter ends. Explain that annualized run-rate growth differs from total projected annual revenue growth.
- Connect Bull/Base/Bear, sliders, numeric drafts and reset to results, Recharts visualization, accessible quarterly table, sensitivity, formula popovers and expandable source evidence. All changes calculate locally on the shared financial fetch. Retain the editorial design and glass controls/results panel.
- Show history/assumption/calculation provenance, dated model origin (not today), source-check freshness, negative FCF handling, relative-quarter timing and the intangible-purchase CapEx limitation. No EV/equity-value/stock-price inference, terminal value or new price/rates integration.
- Source financial/rates JSON, Capital Flow and Market Risk functionality remain unchanged. `docs/outlook-methodology.md` documents exact formulas, source records, timing, presets and limitations. The source dataset is read, not rewritten.

Regression coverage: synthetic TTM and fiscal-continuity failures; pinned historical reconciliation window; older-window disclosure; zero/negative/boundary/invalid numeric inputs; independent geometric-growth and fractional-year NPV cases; sensitivity; presets/reset; browser-visible chart/result changes; no repeat fetch; failed/missing baseline; responsive 375/768/1440px layouts. Final verification is recorded below. Phase 3A remains local and uncommitted for review; only the prerequisite Phase 2B.1 release was pushed/deployed. Market Risk/equity ingestion, scheduling and broader research/model work remain outside this iteration.

Final Phase 3A verification: **43 Python tests, 39 frontend tests and 18 Chrome browser tests pass**. ESLint, strict TypeScript/production build, `scripts.validate_data`, `scripts.validate_rates`, packaged-data checks and whitespace checks pass. Mobile/desktop screenshots were visually reviewed. Source financial JSON is byte-identical to the approved commit (SHA-256 `c90656edbba224b407e45dd314ba1daf423b47bff348a86f6e449632d78b7f22`); rates JSON content is also unchanged, and both files are copied byte-for-byte to `dist/`. No source timestamps or Market Risk/Vite routing files changed. Runtime/public credential-pattern scan passed. No new source access, backend, database, market-price ingestion or Market Risk model was introduced. Safari/Firefox and a full assistive-technology audit were not run; browser verification used Chrome.

### Phase 3A acceptance and release

The owner separately authorized focused acceptance, Phase 3A-only defect fixes, then commit/push and Pages verification on PASS. `docs/outlook-acceptance.md` records the independent raw-source reconciliation, eight 45-digit Decimal reference cases, 216-case deterministic/finite grid, disclosures and limitations. No arithmetic defect was found. The CapEx intangible-purchase caveat is additionally visible beside the baseline, with a browser regression check. Final acceptance counts: **45 Python, 41 frontend, 18 Chrome browser tests**, plus lint, build, both data validators, unchanged financial data and packaging checks. Acceptance is PASS; this later release instruction supersedes the initial local-only handoff. Phase 3B remains outside scope.

## 12. Phase 3B — Market Risk quantitative engine (November 28, 2026)

Authorized scope: pure reusable historical statistics, three-asset long-only optimization, simulator connections, synthetic numerical tests, methodology and unavailable production states. No equity ingestion/redistribution, purchase, new infrastructure, schedule, source-data modification or deployment is included. Phase 3A was already released as `1e260d3` before this work.

Completed:

- `src/lib/quant.ts`: discrete/CCR returns, cumulative/wealth, arithmetic/geometric means, distinct annual mean/geometric returns, sample volatility/covariance/correlation (ddof=1), raw market beta, excess-return OLS alpha/beta, historical Sharpe, long-only weights, matrix portfolio moments and weighted daily-return Sharpe. Invalid/nonfinite calculations fail explicitly; undefined ratios remain null.
- `src/lib/frontier.ts`: exact three-asset simplex face/line quadratic minimization, upper efficient branch and face-wise maximum Sharpe with positive-ratio global optimality certificate. Handle active boundaries, singular PSD, nonpositive excess means, zero volatility and numerical conditioning without a regularizer or a random-cloud frontier.
- `src/lib/riskData.ts`: existing price-contract/rights guard plus runtime rates boundary, calendar windows/prior-close checks, common complete session returns, minimum 20 observations, strictly prior-date DGS3MO alignment, seven-day observation/72-hour source limits and ephemeral effective daily conversion. Missing rates withhold Sharpe/alpha/max-Sharpe while valid price-only analysis survives; missing prices withhold the window rather than bridge days.
- `PortfolioSimulator` and `RiskHistoryChart`: current portfolio statistics/point, wealth and efficient frontier, maximum-Sharpe display, source/table alternatives, equal-weight/SPY comparisons, synchronized allocation/reset and financial explanations. Tests supply explicitly labeled synthetic analysis; App supplies no equity dataset and never opts into fixtures. Production shows unavailable results/curves instead of the old fictional chart, while controls retain state and provide meaningful feedback.
- Isolated exact-fraction/Decimal golden cases, analytic optimizer weights and dense independent grid check, missing/non-overlapping sessions, risk-free missing/stale/future/zero/negative cases, simulator updates/reset and browser production unavailable checks. No fixture is imported by runtime code or placed under public data.

Methodology and numerical limits: `docs/market-risk-methodology.md`. Licensing gates and actual provider/event/calendar/vintage verification remain mandatory before production data injection. Permission booleans do not themselves establish legal rights. Latest-revised histories are not a point-in-time backtest. No SEC/FRED observations or Capital Flow/Outlook calculation/page implementations changed. Stop locally after Phase 3B for acceptance; no commit/push is requested for this phase.

Final verification: **47 Python tests, 60 frontend tests and 19 Chrome Playwright tests passed**, plus ESLint, TypeScript/Vite production build, SEC validation and FRED validation. The final future-calendar guard additionally passed all eight risk-data tests. Browser checks cover 375/768/1440px, keyboard controls/reset, unavailable production statistics, existing Capital Flow/Outlook behavior and broken repository asset-path detection. Desktop/mobile Market Risk screenshots were visually inspected. `git diff --check` passed. Source JSON compares unchanged with HEAD; both public datasets match packaged `dist/data/` byte-for-byte. No test fixture imports are present in `src/` or `public/`; no test fixture payload or common secret patterns were found in the bundle. Build output, local environments, dependencies and verification artifacts remain ignored. No equity acquisition, workflow change, commit, push or deployment was performed.


## 13. Phase 4A ? automated official-source refresh (November 30, 2026)

- Added timezone-aware daily 20:15 New York refresh plus manual dispatch, calling the shared reusable Pages workflow under one publication lock. Bot data commits continue directly to deployment; no PAT, recursive trigger or force push.
- Added paired SEC/FRED orchestration, fresh-candidate validation, all-or-nothing publication, retained first-retrieved lineage/history, no-change dataset determinism, explicit compatible filing/quote revision audit, and protected manual disclosure dates.
- Added version-matched source checks and independent source/reporting/manual dates in the existing Sources dialog. Release completion comes from the public successful Actions run, with an honest unavailable state if unconfirmed. Existing design, models and market-data licensing gate are preserved.
- Added offline failure/rollback/revision/workflow tests and frontend/browser freshness regressions. Existing accounting mutation tests use a controlled in-memory source clock after validating the actual archive, so legitimately retained older source evidence cannot break future refreshed releases.
- Operations, setup and recovery: `docs/automated-refresh.md`. Required secret: `SEC_USER_AGENT`; keyless official FRED CSV.

Verification: local 63 Python, 62 frontend and 21 Chrome browser tests, lint, production build and both archived-data validators. Live scratch fetch succeeded for SEC/FRED without changing production financial JSON. Final GitHub execution evidence follows. No Phase 4B or additional models are authorized.


Phase 4A live result: **PASS** ? [manual refresh/deployment 46522886843](https://github.com/StarvingBaby/AI_Money_Flow/actions/runs/46522886843), completed 2026-11-30T22:04:07Z. Bot commit `b18a271` updated only rates/status; FRED now has 754 reported quotes, latest 2026-11-27. SEC financial JSON is unchanged from Phase 3B; Data Center manual verification and models remain unchanged. The runner curl CSV path failed safely in the first two attempts; the existing standard Python CSV client succeeded without credentials or weaker validation. Failure diagnostics now identify stages and safe HTTP statuses while redacting contact/secrets. Full evidence and failure history: `docs/automated-refresh.md`. Daily cron execution has not yet been observed.


## 14. Phase 4B ? research instruments and financial interpretation

November 30, 2026. Implemented three Capital Flow lenses with retained company/history state and per-lens metrics; company-wide cash CapEx/intensity/YoY, cash-flow coverage/OCF/FCF/margin, and descriptive investment-versus-Data-Center comparisons. Pure calculations live in `src/lib/research.ts`, deterministic interpretations in `researchInsights.ts`; no API narrative generator, new model or data acquisition is added.

Comparison uses the immediately preceding calendar quarter-end, a maximum 35-day NVIDIA lag, and majority overlap of actual reporting intervals. A common earliest positive pair establishes separate series baselines. Missing/zero denominators, incompatible definitions, incomplete cohorts and unsupported YoY remain unavailable. Missing interior anchors remain gaps; newer unmatched observations are explicitly disclosed. Absolute views remain valid without a positive index baseline. Raw periods, amounts, source lineage and definitions stay accessible. Evidence tables populate on demand without changing their design or keyboard behavior.

Dated findings and next-year conditional implications: `docs/research-findings.md`. Current snapshot: Meta intensity 52.54%; Alphabet coverage 0.82x with negative project FCF; three-company CapEx / Data Center indices 424.55 / 476.93 over 11 explicitly offset pairs. These are observations/interpretations, not AI-specific ROI, payment attribution, causal evidence or forecasts. Live narratives recompute from loaded data/selection; the report is a dated snapshot.

Focused acceptance and release authorization: `docs/research-acceptance.md`. Independent 45-digit Decimal audit reconstructs all 320 populated records from stored original inputs and reconciles 252 narrative configurations. Run `npm test` then `python -m tests.research_audit` to reproduce the current snapshot audit. Targeted missing-data, bad-unit/period, zero-baseline, definition-version, refresh/re-render, keyboard, mobile and all-page regression cases are included. No SEC/FRED/status JSON, ingestion/refresh/deploy workflows, approved Outlook calculations or Market Risk implementation changed. Release results are reported after the existing deployment workflow finishes; stop after Phase 4B.


Phase 4B focused acceptance: **PASS** after confirmed Phase 4B fixes, 63 Python / 82 frontend / 26 Chrome browser checks, lint, TypeScript/production build, both archive validators and a 252-case independent Decimal audit. Mobile table arrow-key scrolling was separately rechecked at 375px; all three research viewport checks passed. Financial/FRED/status datasets are unchanged and packaged identically; refresh/deploy workflows and Market Risk/Outlook implementations are unchanged. `docs/research-acceptance.md` records the three supported findings, actual fiscal/calendar offsets, corrections and remaining limits. This later acceptance instruction authorizes commit/push and existing Pages deployment on PASS, superseding the initial local-only handoff. No next phase is authorized.
