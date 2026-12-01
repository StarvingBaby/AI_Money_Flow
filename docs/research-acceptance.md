# Phase 4B financial research acceptance

**Decision: PASS.** November 30, 2026. This is financial/UI acceptance of the checked local implementation, not a claim that deployment had already succeeded when this document was written. The owner authorized commit/push and production verification on PASS; the resulting Actions run is reported in the release handoff.

## Independently verified findings

Snapshot **c1357aa147de243a**; USD billions. See [research findings](research-findings.md) for native periods, source links, complete peer values, formulas and next-year conditional assumptions.

1. **Meta's investment intensity is highest among the three tracked firms:** **33.942 / 64.601 = 52.54098234%** for **2026-07-01–2026-09-30**, versus Microsoft's **42.66084375%** and Alphabet's **40.25412104%**. The actual dates match despite Microsoft's different fiscal-quarter name. This is company-wide cash PPE per revenue dollar, not AI-specific spending or investment profitability.
2. **Alphabet's quarterly cash spending exceeds OCF:** **42.290 / 51.355 = 0.82348359×**, FCF **−9.065**, margin **−7.10551275%**, for the same July–September 2026 interval. Coverage declined from **39.069 / 44.924 = 0.86966877×** in April–June 2026. This is a matched-quarter cash comparison, not proof of distress, financing sources or AI ROI. Lease/noncash exclusions and working-capital timing matter.
3. **Both investment and supplier revenue grew across an explicitly offset window:** cohort CapEx **29.364 → 124.664** gives index **424.54706443**, or **+324.55%**; Data Center **22.563 → 107.610** gives **476.93125914**, or **+376.93%**. Baselines are **2024-01-01–2024-03-31** and **2024-01-29–2024-04-28**; latest intervals are **2026-07-01–2026-09-30** and **2026-07-27–2026-10-25**. Eleven pairs qualify. Latest YoY is **100.50180134% / 110.11422435%**, using each series' valid prior-year quarter. These are descriptive changes, not returns on investment, direct payments, causal effects or a correlation estimate.

## Formula, lineage and refresh checks

- Independently reconstructed **320 populated normalized records** from original XBRL values/YTD differences, OCF−CapEx parents and original USD-million manual disclosures. Existing financial validators also pass; no new original-filing download/audit is claimed.
- A separate Python **45-digit Decimal** calculation reconciled the numerical text, issuer rankings, direction of coverage change, original dates and evidence IDs in **252 narratives**: seven company selections × three history windows × twelve instruments. It does not call the TypeScript research calculations. Reproduce with `npm test` then `python -m tests.research_audit` (artifact output is ignored).
- Ratios require matched issuer, fiscal metadata, currency/scale and exact intervals. Cross-company rankings require common intervals. FCF amounts must reconcile before cash-coverage interpretations appear. Missing latest coverage cannot silently select an older ranking.
- Index denominators are each series' own earliest joint positive pair in the selected window. Zero baselines disable indexing, not otherwise valid absolute observations. YoY checks fiscal year/quarter, source concept/definition, actual year-gap bounds and positive prior values. Prior-year evidence can be outside the visible window.
- Growth pairing uses the preceding actual calendar quarter-end, **0–35 days** of NVIDIA lag and majority overlap. Baseline/current end offsets are **28/25 days**, with **63/66 overlap days**. Interior gaps stay null; incomplete cohorts are withheld; newer unmatched coverage is explicitly disclosed. No interpolation or fiscal-label-only matching.
- Dataset/selection changes recompute or invalidate dependent text. Tests cover value changes, refreshed missing revenue, missing companies, absent latest periods, invalid units/denominators, ambiguous disclosures and incompatible Data Center definitions. Runtime imports no numerical fixtures and calls no narrative/AI API.

## Confirmed Phase 4B issues fixed

- Separated absolute availability from positive index-baseline availability in `researchInsights.ts`.
- Added cross-company interval, complete cash-input and FCF-arithmetic guards; retained declared latest coverage as a missing-data boundary.
- Disclosed newer unpaired periods and earlier non-indexable pairs; corrected Data Center terminology to **market-platform revenue**.
- Populated Capital Flow evidence tables on demand to avoid duplicate hidden tables slowing controls; preserved native keyboard disclosure behavior. Kept mobile alignment dates intact in a labeled keyboard-scrollable region. Other pages and shared financial methodologies were not redesigned.

## Verification and limits

**63 Python tests, 82 frontend tests and 26 Chrome Playwright tests pass**, along with ESLint, TypeScript/production build, both financial archive validators, independent numerical audit and dataset packaging checks. Browser checks cover all three pages at **375/768/1440px**, keyboard lens/metric controls, retained selections, mobile table scrolling, reset/navigation, missing/refresh states, original source access and repository-subpath assets. Mobile/desktop screenshots were inspected. No timeout or validation threshold was loosened.

Financial, FRED and status JSON remain unchanged from the pre-Phase-4B commit; ingestion, refresh/deploy workflows, Market Risk and Outlook calculations are unchanged. The existing deployment workflow is reused.

Remaining limits: period pairing is approximate, quarter-length differences can affect YoY, company-wide cash spending is not AI-specific, Data Center uses a manually verified compatible recast series, and public equity-data authorization remains unresolved. This is Chrome regression coverage, not a full multi-browser/screen-reader certification. The findings report is dated; the UI updates on loading/refreshed input. Conditional Outlook numbers retain their older consolidated baseline and are neither a rolling calendar forecast nor a company valuation. No unsupported final AI-industry economic conclusion is asserted.
