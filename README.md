# AI Money Flow

An interactive quantitative-finance research publication built with React, TypeScript, Vite and Recharts. Phase 2A connects **Capital Flow only** to source-traceable financial statements. Market Risk and Outlook remain labeled UI previews.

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

Browser tests use locally installed Google Chrome and the built app under `/AI_Money_Flow/`. They start/stop their own preview server, test all views at 375/768/1440px and write screenshots to ignored `artifacts/`. Build before rerunning browser tests after changes. Hash routing and relative assets support a future GitHub Pages project path. No deployment workflow is included yet.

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

Phase 2B, Market Risk/Outlook data integration, quantitative portfolio/forecast models, scheduled workflows and public deployment remain deferred pending approval.
