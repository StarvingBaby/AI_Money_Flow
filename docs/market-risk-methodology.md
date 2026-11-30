# Market Risk engine — Phase 3B

Implemented November 28, 2026. Historical sample estimates are not forward expected returns. No equity provider is authorized or connected: production statistics, wealth paths, frontier and optimum remain unavailable. Synthetic inputs exist only under `tests/fixtures/`, never as published observations.

## Returns and annualization

Pure functions in `src/lib/quant.ts` use decimal simple returns `r=P_t/P_(t−1)−1`; CCR is separately `ln(P_t)−ln(P_(t−1))`. Covariance, volatility, regression and portfolios consistently use **simple** returns. Wealth starts at 100 at the prior close and compounds `∏(1+r)`; cumulative return subtracts one from that product. Already dividend-adjusted levels receive no second dividend addition.

- Arithmetic mean: `mean(r)`; geometric mean: `exp(mean(log(1+r)))−1`.
- Annualized arithmetic historical mean proxy: `252×mean(r)`.
- Session-annualized geometric growth: `exp(252×mean(log(1+r)))−1`. This is not calendar-date CAGR or a forward expectation.
- Annual volatility: `sd_sample(r)×sqrt(252)`; annual covariance: `252×Cov_sample`, **ddof=1**. Every column/pair uses the same observations.
- Correlation: covariance divided by sample standard deviations; a zero-variance denominator is null.

Invalid dimensions, nonfinite samples, missing/nonpositive prices, returns below −100%, insufficient samples and overflow throw `QuantError`; analysis catches it and returns unavailable. A genuine total-loss return can compound to zero wealth, but missing data never becomes zero. Centered offsets give constant series exactly zero variance without an arbitrary volatility floor. Undefined ratios remain null, not Infinity or invented zero estimates.

## Sessions, rates, Sharpe and CAPM

`src/lib/riskData.ts` validates the price contract and three redistribution permissions. Windows are relative to the last supplied price session: 3 calendar months, 1 year, 3 years or Max, with month-end clamping, a retained prior close and at least **20 daily returns**. Unsupported requests remain unavailable rather than silently shortening history. The future adapter must independently audit the expected exchange calendar. All three assets need raw and adjusted quotes on every selected session: missing/non-overlapping sessions withhold the window, with no intersection that bridges missing days, zero-fill or equity forward-fill.

The runtime rates boundary checks source metadata, units, original quotes, missing statuses, calendar and policy; Python remains the authoritative publication/hash gate. FRED DGS3MO annual quotes convert ephemerally via `rf_daily=expm1(log1p(yield_percent/100)/252)`. This approximates an investment-basis yield as an effective annual return; it is **not Treasury pricing or a realized bond return**. The source JSON remains raw annual quotes and is never rewritten.

For return end date t, choose the latest nonmissing observation **strictly before t**, at most seven calendar days old and inside the supplied rates window. Retain source dates and calculated daily rates in the audit table. A source check must be within 72 hours (five-minute future clock-skew allowance). Missing/stale rates withhold the whole window's Sharpe, CAPM alpha and maximum-Sharpe estimate; price-only statistics/frontier remain available. Never drop dates to obtain a ratio or substitute a fixed rate. Genuine zero/negative yields remain valid.

Historical Sharpe is `252×mean(r−rf)/(sd_sample(r)×sqrt(252))`, using **raw-return volatility** in the denominator as specified in the approved plan. Portfolio Sharpe uses the identical complete risk-free vector. The optimizer's annual risk-free mean is `252×mean(rf_daily)`, matching the same excess-return numerator.

Raw market beta is `Cov(r_i,r_SPY)/Var(r_SPY)`. CAPM separately fits `r_i−rf = alpha_daily + beta_excess×(r_SPY−rf) + residual`; annual alpha is **252 times the daily OLS intercept**, not compounded realized alpha. Excess beta may differ from raw beta if rf varies. Zero excess-benchmark variance withholds the regression. SPY is a proxy, not the theoretical market portfolio. Background: [Kenneth French's official data library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html); no data from it was acquired.

Date alignment never uses later dated observations. **Latest revised histories do not establish historical publication-time availability**; true vintage/release timestamps remain a separate requirement, and no point-in-time trading-backtest claim is made.

## Portfolio and optimization

Long-only weights sum to one internally, 100% in the UI. Default 30/30/40 is illustrative. The last edited NVDA/SOXX weight takes priority, reducing the other if needed; SPY is the remainder. Fixed weights applied to every daily return mean **daily cost-free rebalancing**, not buy-and-hold. Portfolio mean is `wᵀmu`, variance `wᵀΣw`, volatility its square root. Equal thirds and SPY use the same window/rates. These historical means/covariances are not forecasts.

The exact, three-asset implementation in `src/lib/frontier.ts` avoids an optimizer dependency:

1. Global minimum variance evaluates vertices, edge quadratic minima and a feasible two-variable interior stationary point.
2. Fixed budget and target return cut the simplex into a line segment; enumerate feasible endpoints and minimize that segment's scalar convex quadratic. Nonnegative weights include active boundaries and singular PSD cases.
3. Show 41 constrained-optimum target samples from global minimum variance to maximum feasible mean: the **upper efficient branch**, not random feasible points labeled efficient. Degenerate frontiers may be a single point.
4. Maximum Sharpe evaluates vertices, edge stationary points and a feasible full-support tangency solution. Search all faces, not only the displayed frontier: negative excess means can put the maximum ratio off that branch. A positive-Sharpe candidate must pass a global concave supporting-plane certificate; uncertifiable conditioning returns unavailable. With nonpositive excess means, a maximum finite ratio occurs at a vertex by the volatility triangle inequality.

Covariance must be finite, symmetric and PSD. A pivoted Schur-complement check uses scale-relative tolerance `128*n*epsilon*max|Σ|`, with no diagonal loading. Only roundoff-sized negative variance is clipped to zero. Optimizer ties/zero-risk checks also use scale-relative machine precision. A numerically zero-risk positive-excess portfolio prevents a reliable finite maximum Sharpe; wholly zero-risk inputs also withhold Sharpe. Optima can be nonunique. These are in-sample estimates, not recommended allocations. Quadratic-objective background: [Boyd and Vandenberghe, Convex Optimization §4.4](https://stanford.edu/~boyd/cvxbook/bv_cvxbook.pdf).

## Integration and test boundary

`MarketRisk` accepts future datasets via props and revalidates them. App currently supplies none and makes no equity request. Fixture opt-in exists only in isolated analysis tests; production never enables it. `PortfolioSimulator` recalculates return/volatility/Sharpe/current chart point on weight changes. Components label fixture analysis explicitly. No synthetic-data route or price loader is shipped. JSON permission booleans document a human-reviewed agreement; they cannot create legal rights.

Tests use independent exact-fraction/45-digit Decimal statistics, analytic diagonal-covariance GMV/target/tangency cases, an independent dense simplex-grid bound, singular/indefinite matrices, negative excess means, missing sessions/rates, stale/future timestamps, genuine zero/negative yields, synchronized controls/reset and honest browser unavailable states. Capital Flow, Outlook and SEC/FRED source values are preserved. No ingestion, paid account, backend, database, schedule or deployment is part of this phase.
