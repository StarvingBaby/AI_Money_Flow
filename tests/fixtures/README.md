# Contract fixtures — synthetic test inputs only

`rates.csv` contains invented yields, a genuine zero, a negative value, explicit missing markers, and omitted weekend dates. `market_prices.json` contains invented NVDA/SOXX/SPY prices, a fictional NVDA 2:1 split and a fictional SPY distribution. Its short calendar is a test calendar, not an exchange calendar or real history.

No fixture is under `public/` or imported by application runtime code. They must never be relabeled as reported observations or used for investment conclusions. Python tests exercise the price contract with explicit fixture permission; production validation rejects that purpose/license. Production ingestion and a true exchange-session calendar remain blocked on verified data authorization. No return, Sharpe or portfolio model is tested or implemented here.
