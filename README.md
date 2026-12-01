# AI Money Flow

An interactive quantitative-finance research publication built with React, TypeScript, Vite and Recharts. Capital Flow uses source-traceable financial statements; Outlook calculates quarterly NVIDIA scenarios. The Market Risk quantitative engine is implemented and tested, but production results remain unavailable pending verified equity-data authorization.

## Local application

Requires Node 22.12+ and npm:

```sh
npm ci
npm run dev
```

On PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`. Open Vite's printed local URL. For a production preview, run `npm run build` followed by `npm run preview`.

```sh
npm test
npm run lint
npm run build
npm run test:browser
```

Browser tests use locally installed Google Chrome and the built app under `/AI_Money_Flow/`. They start/stop their own preview server, test all views at 375/768/1440px and write screenshots to ignored `artifacts/`. Build before rerunning browser tests after changes. Vite uses `/AI_Money_Flow/` for the actual repository's Pages project path. The local dev/preview URL includes that same subpath.

## GitHub Pages public preview

Repository: `https://github.com/StarvingBaby/AI_Money_Flow`, deployment branch: **master**. Expected public URL:

**https://starvingbaby.github.io/AI_Money_Flow/**

One-time repository setup:

1. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
2. In **Settings → Actions → General**, enable Actions and permit the official `actions/*` actions used by this workflow. Organization policy must permit Pages deployments and OIDC tokens.
3. If the `github-pages` environment restricts deployment branches or requires reviewers, allow `master` and approve deployments as required. If Pages is unavailable for the repository's visibility/plan, resolve that in GitHub before deploying; this workflow does not change repository visibility.

Push to `origin/master` to run `.github/workflows/deploy.yml`, or open **Actions → Deploy public preview to GitHub Pages → Run workflow** and select `master`. The workflow installs dependencies with `npm ci`, runs Python accounting tests and snapshot validation, runs frontend tests/lint/typecheck/build, checks that packaged financial JSON matches the supplied snapshot byte-for-byte, uploads only `dist/`, then deploys through the `github-pages` environment. The deployed URL is recorded on the deployment job.

Build jobs receive `contents: read`; only the deployment job receives `pages: write` and `id-token: write`. No personal access token, SEC contact, financial API key, or backend is required by the workflow. `dist/`, `node_modules/`, `.env*`, caches and screenshots remain ignored; the workflow uploads a build artifact rather than committing generated assets.

Hash links `#/capital`, `#/risk` and `#/outlook` work on direct load and refresh because Pages serves the same index document. JavaScript/CSS use Vite's `/AI_Money_Flow/` base, and financial JSON fetches/downloads use `import.meta.env.BASE_URL`. For a repository rename, update `vite.config.ts`, the browser-test subpath in `playwright.config.ts`, and the documented public URL together.

This is a public research preview. CI uses `--allow-stale` for archived-data validation so deploying an approved snapshot does not require new extraction; it still checks arithmetic, units, periods, provenance and reconciliations. No timestamps are changed. The site displays original reporting/check dates and flags overdue source checks. Automatic financial refresh remains deferred. Market Risk results remain unavailable without authorized prices; Outlook outputs are conditional calculations.

To retry a failed deployment, fix the reported error/settings and rerun the workflow. A failed build does not invoke deployment. A new successful push replaces the preview; an earlier version can be restored through a reviewed revert commit and redeployment. Do not force push.

## Reproduce the financial dataset

Python 3.10+ is sufficient. Phase 2A uses the standard library and exact integer USD; no pip dependencies are required. `requirements.txt` documents this choice. The local MinGW Python lacks compatible pandas/NumPy wheels, and this small accounting dataset does not require array processing. Those libraries remain an option for later statistics work.

Configure a descriptive SEC User-Agent using your genuine contact email. Keep it in your shell or a future Actions secret/variable; never add it to frontend code or commit it. Example PowerShell configuration (replace the placeholder):

```powershell
$env:SEC_USER_AGENT = 'AI Money Flow research your-contact@example.org'
python -m scripts.refresh_financials
python -m scripts.validate_data
python -m unittest discover -s tests/python -v
```

The refresh fetches four SEC Company Facts responses, throttles below two requests/second, normalizes the latest five years of quarter ends and validates the complete candidate before an atomic replacement of `public/data/financials.json`. The snapshot contains a schema version, content-based dataset version, exact periods, per-source timestamps, original reported observations, calculation component IDs, audit checks and warnings. No browser request goes to the SEC.

Raw responses are cached in ignored `.data-cache/`. To reproduce from those exact responses without network access:

```sh
python -m scripts.refresh_financials --offline --as-of 2026-11-26
```

Offline mode retains original source retrieval timestamps and rejects caches older than 72 hours. It is not an automatic network-failure fallback. For arithmetic/schema auditing of an older committed snapshot, use `python -m scripts.validate_data --allow-stale`; this does not relabel or publish stale data as fresh. `--start`, `--as-of`, `--cache-dir` and `--output` are documented by `python -m scripts.refresh_financials --help`.

If a fetch, reconciliation or quality check fails, the previous published file remains unchanged. No invalid or illustrative fallback is substituted. The browser shows loading/error states for unavailable or invalid JSON, an empty state for no selected series, and an overdue-source-check notice after 72 hours.

## Data coverage and accounting limits

The initial snapshot uses a November 26, 2026 filing cutoff:

| Series | Quarter ends | Coverage |
|---|---|---|
| MSFT / Alphabet / Meta consolidated financials | 2021-12-31 to 2026-09-30 | 20 quarters each |
| NVIDIA consolidated financials | 2022-01-30 to 2026-07-26 | 19 quarters |
| NVIDIA Data Center revenue | 2024-04-28 to 2026-10-25 | 11 manually verified quarterly disclosures |

NVIDIA cash CapEx/FCF is missing for three 2022 quarters; Alphabet revenue is unavailable for 2023-12-31 under the strict same-concept subtraction policy. Missing amounts are null with reasons. NVIDIA Data Center coverage is shorter than the five-year target and newer than this SEC consolidated snapshot.

Hyperscaler CapEx uses cash PPE purchases, excluding finance-lease principal/noncash additions. NVIDIA uses the broader disclosed PPE **and intangible** purchases concept; this exception is explicit on the page. Project FCF = OCF − cash CapEx, which differs from company-defined FCF where principal payments are also deducted. Total selected-company CapEx is a spending proxy, not a payment to NVIDIA.

The Data Center CSV in `data/manual/` is an intentional manual fallback from NVIDIA's official revenue table. It retains source URLs, table locators, exact periods, reported units, definition version, publication and verification dates. To update it, read the official disclosure, confirm period/definition continuity and enter only verified values. Rerun the pipeline and tests; do not extend values by interpolation. Its check date is distinct from the SEC check date.

## Code and evidence

- `scripts/`: SEC adapter, per-issuer concept mappings, duration normalization, atomic publication and validation CLI.
- `data/manual/`: NVIDIA disclosure observations and independent reconciliation checks.
- `public/data/financials.json`: validated financial snapshot, including original input observations.
- `src/types/financials.ts`, `src/lib/financialData.ts`, `src/lib/useFinancials.ts`: typed contract, runtime boundary, matched-period accounting ratios, static data loader.
- `src/components/FinancialChart.tsx`, `FinancialEvidence.tsx`: charts, accessible tables and input-level evidence.
- `src/fixtures/preview.ts`: synthetic Market Risk UI fixtures only; Capital Flow imports no preview fixtures.
- `tests/python/`, `tests/`: accounting, validation, last-good-data, data-boundary and interaction tests.

Read [docs/data_audit.md](docs/data_audit.md), [docs/methodology.md](docs/methodology.md), [DATA_SOURCE_PLAN.md](DATA_SOURCE_PLAN.md) and [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for source definitions, known gaps and phase gates.

The approved editorial design, selective translucent controls, native sources modal/popovers, keyboard access and reduced-motion behavior are preserved. Optional Google Fonts use local Georgia/Arial fallbacks. No credentials are needed by the browser.

Production equity ingestion, published Market Risk results and scheduled financial refresh remain deferred. Separate Phase 3A/3B authorizations add the Outlook and quantitative risk engines; see their records below.


## Reliability gates (Phase 2A.1)

Deployment installs Chrome and runs `npm run test:browser` against the production build before uploading the Pages artifact. Tests cover the repository base path, loaded assets/JSON, navigation, responsive layouts, keyboard input, data-error states and incomplete stacks. Numeric text edits commit on Enter or blur; Escape cancels an edit and empty/invalid drafts revert to the committed value.

Refresh rejects conflicting newer filing evidence, incompatible Data Center definitions, malformed metadata, invalid FCF lineage, and loss of previously verified observations within retained coverage. Failure leaves the prior snapshot untouched. Only periods older than the new issuer coverage window may roll off automatically; an authoritative withdrawal needs a separately reviewed data migration. See `CODE_REVIEW.md` for resolved findings and limitations. The financial snapshot and original source timestamps are unchanged by this hardening iteration.

## Risk-free data foundation (Phase 2B.1)

Official FRED DGS3MO annual yield quotes are in `public/data/rates.json`, separate from Capital Flow's unchanged `financials.json`. The initial requested window is 2023-11-20 through 2026-11-27; 752 quotes are available through 2026-11-24. Missing source dates and markers remain null. Ingestion exports annual quotes only. The later Phase 3B engine supports ephemeral daily conversion/Sharpe/portfolio calculations, but production has no authorized equity input and shows no numerical risk results.

```sh
# Default: official keyless FRED CSV, three years plus a calendar buffer
python -m scripts.refresh_rates
# Local MinGW urllib TLS requests timed out; this explicit CSV alternative worked
python -m scripts.refresh_rates --start 2023-11-20 --end 2026-11-27 --http-client curl
# Reproduce the same cached request, keeping original source timestamps
python -m scripts.refresh_rates --offline --start 2023-11-20 --end 2026-11-27 --output artifacts/rates-replay.json
python -m scripts.validate_rates
python -m unittest discover -s tests/python -v
```

Optional API transport: `python -m scripts.refresh_rates --transport api`. Set `FRED_API_KEY` only in your process environment (or an eventual Actions secret of that name); never use a `VITE_` variable, put a key in a command argument, or commit an environment file. No credential is required for CSV. API responses/retries/redaction are unit-tested; live authenticated API access is unverified. `--offline` requires the same cached window and a source check no older than 72 hours. To audit an archive, use `python -m scripts.validate_rates --allow-stale`; that does not refresh it. CI validates the included rates archive and verifies byte-identical packaging without network ingestion or secrets.

See [rates methodology](docs/rates-methodology.md), [market/rates contracts](docs/market-data-contract.md), and [market-data licensing investigation](docs/MARKET_DATA_FEASIBILITY.md). Equity licensing remains blocked: advertised display plans do not prove downloadable JSON or derived-return redistribution rights. Seek a university entitlement with explicit public export permission or a scoped Tiingo academic quote/waiver before approving ingestion. Fixtures are synthetic test inputs outside `public/`; they are not financial observations. Scheduled refresh and actual Market Risk integration remain later work.

## Outlook quarterly scenarios (Phase 3A)

Outlook uses the latest complete four consecutive consolidated NVIDIA quarters, sums TTM revenue/OCF/cash CapEx/FCF, and calculates historical FCF margin. The initial baseline is 2025-07-28 through 2026-07-26; TTM revenue $302.969bn and FCF $127.006bn. Missing inputs never become zero; older complete windows are explicitly dated, and no complete window means unavailable results. Newer Data Center disclosures are excluded.

Quarterly revenue starts from TTM revenue / 4. An effective annual run-rate growth assumption converts via `(1+g)^(1/4)-1`; a constant assumed margin gives each quarter's FCF. An effective annual discount rate converts separately via `(1+r)^(1/4)-1`, and each quarter-end FCF is discounted for q=1…4. The displayed four-quarter FCF PV is neither enterprise value nor equity value. The annualized run-rate input differs from total four-quarter revenue growth; both are explained in the UI.

Bull/Base/Bear, sliders, keyboard numeric inputs, reset, charts, source tables and one-at-a-time sensitivity run locally with no repeat data fetch. See [Outlook methodology](docs/outlook-methodology.md) for formulas, exact baseline periods, provenance, timing, fixture tests and the NVIDIA intangible-purchase CapEx limitation. No equity prices, backend, database or Market Risk calculations are involved.

## Market Risk engine (Phase 3B — local acceptance pending)

`src/lib/quant.ts` implements discrete/CCR returns, compounding, arithmetic/geometric returns, consistent 252-session annualization, ddof=1 covariance/correlation, raw beta, excess-return regression alpha, aligned historical Sharpe, portfolio moments and daily-rebalanced returns. `frontier.ts` implements exact three-asset long-only constrained optima and maximum Sharpe with numerical validation/certification. These are historical sample estimates, not future expected returns or allocation recommendations.

The connected simulator recalculates return/volatility/Sharpe and a current-portfolio chart point when validated data is provided. In the shipped App, **no equity dataset is supplied or fetched**: statistics, wealth curves, frontier and optimum remain explicitly unavailable. Allocation, reset, visibility and period requests work with honest feedback. No synthetic market path is drawn in production; fixture-ready simulator behavior is tested in isolation with an explicit test-data badge.

Missing prices/non-overlapping sessions invalidate a window; missing/stale risk-free data withholds Sharpe/alpha/maximum Sharpe without inventing a rate or dropping days. Rates use strictly prior observations, the documented effective-rate approximation and seven-day/72-hour age limits. SEC/FRED JSON and Outlook/Capital Flow calculations are unchanged.

See [Market Risk methodology](docs/market-risk-methodology.md) for exact conventions, solver scope, conditioning limits, alignment and tests; [licensing report](docs/MARKET_DATA_FEASIBILITY.md) for the unresolved production gate. Written rights, actual ticker coverage, corporate-action reconciliation, a verified exchange calendar and publication-time/vintage evidence remain separate requirements. No ingestion, paid account, backend, database, schedule or deployment is included. Stop after Phase 3B for acceptance review.


## Phase 4A ? daily official data updates

SEC financials and FRED DGS3MO now have a daily **8:15 PM America/New_York** refresh workflow with manual dispatch. Configure the repository Actions secret **SEC_USER_AGENT** with a descriptive project name and genuine contact email. FRED uses official CSV and needs no API key. See [automated refresh operations](docs/automated-refresh.md) for configuration, safe publication, source/publication timestamps and recovery.

Refresh fetches/validates both sources before publication, rejects historical data loss, preserves unchanged datasets and manual Data Center verification, and audits compatible revisions. The same reusable workflow tests/builds, commits only validated JSON with GITHUB_TOKEN and directly deploys Pages; it does not depend on a bot push triggering deployment. No new backend, model or price provider is added. Earlier phase descriptions of manual-only refresh are historical and superseded here.


## Phase 4B ? evidence-backed research

Capital Flow now offers Investment Intensity, Cash Flow Coverage and Growth Comparison research instruments. Company/history selections persist, while formulas, chart units and finding evidence follow the selected question. Comparisons use explicitly disclosed actual-date pairing, separate positive index baselines, compatible fiscal-quarter YoY inputs and complete selected-company cohorts. Missing data never becomes zero or an inferred total.

See [dated research findings](docs/research-findings.md) and [financial acceptance](docs/research-acceptance.md). UI interpretations are deterministic calculations on the loaded validated snapshot, with original sources and methodological limits. The dated report is not automatically rewritten by daily refreshes. For an independent Decimal/lineage audit of the current snapshot, run `npm test` followed by `python -m tests.research_audit`. Existing SEC/FRED automation and the Market Risk licensing gate are unchanged.
