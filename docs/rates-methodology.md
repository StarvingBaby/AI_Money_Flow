# DGS3MO ingestion and conventions

Phase 2B.1, reviewed November 27, 2026. No risk statistics or portfolio model are implemented.

## Source and publication rights

The [official DGS3MO page](https://fred.stlouisfed.org/series/DGS3MO) identifies daily percent-per-annum Treasury constant-maturity yields on an investment basis, sourced from the Board of Governors' H.15 release. The page carries the **Public Domain: Citation Requested** tag. [FRED terms](https://fred.stlouisfed.org/legal/) permit use of series with that status subject to their prohibited-use rules and attribution. This project uses that one series for non-commercial financial research and retains source/FRED attribution, not FRED charts or branding. This conclusion is specific to DGS3MO, not every FRED series or third-party market data.

Default ingestion uses the official graph CSV download at `https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS3MO&cosd=<start>&coed=<end>`. It needs no credential. CSV headers and series are checked; this download endpoint is less formally specified than the API and could change. The optional [documented API](https://fred.stlouisfed.org/docs/api/fred/series_observations.html) uses `FRED_API_KEY` from the process environment. Its key is never persisted in provenance, errors, cache metadata or subprocess arguments. The API transport is unit-tested with simulated responses; no live API request with a key was made because no key was configured.

On this machine, urllib requests to the FRED CSV timed out; Windows curl successfully downloaded it. `--http-client curl` is an explicit keyless CSV alternative, not a silent provider/cache fallback. Both use the same official URL and validation. Default urllib remains suitable for verification in the eventual Actions runtime; no scheduled refresh is enabled here.

## Preserved observations and missing days

`public/data/rates.json` contains schema/content versions, the requested window, exact quote strings, normalized annual yields, source dates, raw-response SHA-256, attribution, retrieval/success timestamps and the latest **non-null observation date**. Raw source envelopes remain in ignored `.data-cache/`. A repeated poll may update check time without changing the content version or observation dates. This is latest revised history, not ALFRED point-in-time vintages or proof of historical publication availability.

Every calendar date in the requested window has a record:

- `reported`: exact original string and numeric annualized yield. A genuine zero remains zero; negative finite yields are valid.
- `source_missing`: a FRED `.` or empty marker, original marker preserved, numeric value null.
- `no_observation`: absent source row, original value null and numeric value null. This may be a weekend, holiday, release lag or unavailable date; the pipeline does not infer a holiday calendar or call every weekday an equity trading day.

No interpolation, forward-fill, zero-fill or equity-session alignment occurs in ingestion. Requested dates after the last release remain unavailable. Validation rejects malformed/duplicate/unordered dates, incorrect units, invalid values, incomplete API pagination, raw-cache checksum errors, metadata errors, stale retrieval checks (>72 hours), a missing start of history (>7 days), and a latest usable observation more than seven calendar days before the requested end. The seven-day rules are conservative availability gates, not an official FRED release SLA; exceptional source outages require review.

Publication validates the candidate before atomic replacement. Existing non-null observations in the retained window cannot disappear or become null, and an older snapshot cannot roll back the end/check time. A legitimate source withdrawal needs a reviewed migration. Network or validation failures preserve the previous published file and its success timestamp. `--offline` explicitly retains cached timestamps and must match the cached request window. `--allow-stale` on the validation CLI audits an archive; it never refreshes or publishes it.

## Daily-rate convention — raw ingestion, Phase 3B runtime conversion

Proposed approximation: `rf_daily = (1 + yield_percent / 100) ** (1 / 252) - 1`. Treating an investment-basis quoted annual yield as an effective annual rate is an educational simplification, not exact Treasury bill pricing or a realized Treasury return. It is not a bank-discount-yield conversion.

For an equity return ending on date `t`, use the latest nonmissing rate observation **strictly before `t`**, retain its source date/age, and withhold the aligned rate if older than seven calendar days. Never use a future or same-day observation. This observation-date lag does not establish true vintage-time availability. Phase 2B.1 still exports annual quotes and policy text only, with no source-data rewrite. The separately approved Phase 3B engine now implements/tests the ephemeral alignment/conversion and historical risk metrics; production results remain unavailable without authorized equity data. See [Market Risk methodology](market-risk-methodology.md).
