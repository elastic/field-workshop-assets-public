# M2 data: Client Morning Brief (Quillfeather Wealth Partners)

Quillfeather Wealth Partners is a **fictional** wealth management firm. Clients, advisors and analysts are
fictional people; tickers, companies and funds are real. The learner is advisor **Priya Halloran**
(30 clients). Any app must show a banner: **"Not investment advice. Fictional clients for a workshop demo."**

Base data comes from the Apache-2.0 synthetic dataset `synthetic-financial-data` (accounts, holdings,
assets, thematic reports), subsampled and cleaned. Advisor notes, client goals and House Views were
generated with Gemini. Total: **2,050 docs, ~1.2 MB**.

## Indices

| Index | Docs | What it is |
|---|---|---|
| `wealth-clients` | 150 | One doc per client: advisor, risk profile, account type, age, state, portfolio value, written goals |
| `wealth-holdings` | 1,170 | One doc per position (6 to 8 per client): ticker, quantity, price, market value, weight, cost basis, gain |
| `wealth-assets` | 190 | Stocks, ETFs and bonds clients can hold: sector, approximate price, dividend yield, bond coupon/maturity |
| `wealth-advisor-notes` | 410 | CRM notes (call / email / meeting): worries, life events, standing instructions, "call me if..." requests |
| `wealth-research` | 130 | 100 thematic outlooks + 30 "House View" notes (25 tickers, 5 macro themes) with "How to talk to clients" |

## Key fields

**wealth-clients**
- `id` = `client_id` (keyword, e.g. `ACC00288-20b7`), `name` (text + `name.keyword`)
- keyword filters: `advisor`, `account_type` (Aggressive Growth, Growth, Balanced, Conservative, Income-Focused, Retirement), `risk_profile` (Very Low, Low, Medium, High), `state`, `contact_preference`
- `total_portfolio_value`, `cash_balance` (scaled_float); `age`, `holdings_count` (integer)
- `goals` (text) → **`goals_semantic`** (semantic_text)
- dates: `client_since`, `last_review_date`

**wealth-holdings**
- `id` = `holding_id`, `client_id` (keyword, join to clients), `symbol` (keyword, join to assets)
- keyword filters: `sector`, `instrument_type` (Stock, ETF, Bond), `account_wrapper` (Taxable, Traditional IRA, Roth IRA, Trust)
- money: `current_price`, `market_value`, `cost_basis_per_unit`, `unrealized_gain`; `quantity`, `weight_pct` (double, % of the client's total portfolio)
- date: `purchase_date`

**wealth-assets**
- `id` = `symbol` (keyword), `name` (text + `name.keyword`), `instrument_type`, `sector`, `country`, `index_membership` (keyword)
- `price`, `previous_close` (scaled_float), `day_change_pct`, `dividend_yield_pct`, `coupon_rate_pct` (double; null when not applicable)
- dates: `price_date`, `maturity_date` (bonds only)

**wealth-advisor-notes**
- `id`, `client_id` (keyword, join to clients), `client_name` (text + keyword), `advisor`, `channel` (call, email, meeting)
- `symbols_mentioned` (keyword array): tickers the note mentions, by ticker or company name
- `note` (text) → **`note_semantic`** (semantic_text)
- date: `date` (about 30% fall in the last 2 weeks)

**wealth-research**
- `id`, `title` (text + keyword), `report_type` (Thematic Outlook, House View), `author`, `sentiment`, `house_rating` (Overweight, Neutral, Underweight, null for macro and thematic)
- `symbols` (keyword array; empty for thematic outlooks), `sectors`, `themes` (keyword arrays)
- `content` (text) → **`content_semantic`** (semantic_text)
- date: `published_date`

## Sample docs (trimmed)

```json
// wealth-clients
{"id":"ACC00288-20b7","client_id":"ACC00288-20b7","name":"Justin Lynn","advisor":"Priya Halloran","state":"SD","age":58,
 "account_type":"Aggressive Growth","risk_profile":"High","total_portfolio_value":4350000.0,"cash_balance":...,
 "holdings_count":8,"goals":"Intends to fund an extended sailing sabbatical while implementing a multi-year strategy to diversify away from a concentrated semiconductor position..."}
// wealth-holdings
{"id":"ACC00288-20b7-H00-5334","client_id":"ACC00288-20b7","symbol":"NVDA","asset_name":"NVIDIA Corp.","instrument_type":"Stock",
 "sector":"Technology","account_wrapper":"Taxable","quantity":9770,"cost_basis_per_unit":22.8,"current_price":190.0,
 "market_value":1856300.0,"unrealized_gain":1633544.0,"weight_pct":42.67,"purchase_date":"2022-07-30T22:00:00Z"}
// wealth-assets
{"id":"XOM","symbol":"XOM","name":"Exxon Mobil Corp.","instrument_type":"Stock","sector":"Energy","index_membership":["S&P 500","DJIA"],
 "price":115.0,"previous_close":115.21,"day_change_pct":-0.18,"dividend_yield_pct":3.5,"price_date":"2026-10-31T20:00:00Z"}
// wealth-advisor-notes
{"id":"N00019","client_id":"ACC00288-20b7","client_name":"Justin Lynn","advisor":"Priya Halloran","date":"2026-10-29T17:00:00Z",
 "channel":"email","note":"Short email from Justin today. Reconfirmed he is still good with the NVDA plan: \"Still good with the NVDA plan. If it drops 10%, sell half and text me after.\" ...",
 "symbols_mentioned":["NVDA"]}
// wealth-research
{"id":"HV-NVDA","title":"Nvidia: The AI Standard-Bearer","report_type":"House View","house_rating":"Overweight","symbols":["NVDA"],
 "author":"...","published_date":"...","content":"Our view: ... Key risks: ... What to watch: ... How to talk to clients: ..."}
```

## Joins

- `wealth-holdings.client_id` → `wealth-clients.client_id` (every holding has a client)
- `wealth-holdings.symbol` → `wealth-assets.symbol` (every held symbol exists in assets)
- `wealth-advisor-notes.client_id` → `wealth-clients.client_id`; `symbols_mentioned` → `wealth-assets.symbol`
- `wealth-research.symbols` → `wealth-assets.symbol` / `wealth-holdings.symbol`
- **Web → private:** a news story about a ticker → `wealth-holdings` where `symbol` matches → clients → notes.
  Also check ETF holders: news on NVDA, MSFT, AAPL or AVGO also hits holders of `QQQ`, `XLK`, `SMH`, `VGT`, `VOO`, `SPY`, `IVV`, `VTI`;
  oil news hits `XLE`; rate news hits `TLT`, `BND`, `US_T_BOND_*`, `US_MUNI_BOND`, `XLU`, `SCHD`.

Most-held tickers (number of clients): VOO 31, XOM 31, JPM 24, SPY 24, QQQ 23, MSFT 23, AAPL 23, XLU 22, GOOGL 22, TLT 21.
91 of 150 clients hold at least one of AAPL, MSFT, NVDA, AMZN, GOOGL, META, TSLA directly.

## Stories in the data

All planted stories are in **Priya Halloran's** book. A great answer finds them without being told.

1. **The 10% line (Justin Lynn, `ACC00288-20b7`).** NVDA is about 43% of a $4.35M portfolio, very low cost basis
   in a taxable account. Notes over the year set and repeat a standing instruction: *if NVDA drops 10%, sell half,
   don't wait for me*. Latest notes (last 2 weeks) reset the reference level and ask for a same-morning call.
   Any NVDA or AI-chip news should put him at the top, with the trigger and the tax angle.
2. **"Call me first" (Karen Garza `ACC00021-54eb` on LLY; Jennifer Gonzalez `ACC00428-396e` on AAPL).**
   Both asked, repeatedly, to be **called the same day** about any news on that one holding. Karen (71, widow)
   holds LLY from her husband's estate (about 18%); Jennifer (surgeon) holds AAPL (about 23%) and prefers a call
   to email. Other advisors' clients have softer "keep me posted" requests, which are noise by comparison.
3. **Income retiree vs rate cuts (Tamara Harris, `ACC00503-e5d0`).** Couple needs about $9,500/month from
   TLT, 5-year Treasuries, munis, SCHD, VZ, T, DUK and KO and never sells principal. Notes worry about Fed rate
   cuts (reinvestment risk), CPI vs their real costs, and dividend safety on the telecoms. A Fed or CPI story
   should surface them with income-focused talking points.
4. **"Nervous about AI" but owns it through funds (Amanda Whitehead, `ACC00504-362b`).** Says she wants
   nothing to do with AI stocks and owns "just index funds", yet holds QQQ, XLK, SMH and VOO (about 65%).
   No single AI stock in her holdings, so only ETF look-through catches her. House View `HV-MACRO-AI-ETF`
   covers exactly this.
5. **Oil, twice (Johnathan Jackson, `ACC01516-34f6`, TX).** Works for an oilfield services company in Midland;
   about 60% of the portfolio is XOM, CVX, COP, EOG, XLE, SLB. "When crude drops, I lose twice." Asked to be
   flagged on big crude or OPEC+ moves. Any oil story should surface him with the job-plus-portfolio angle.

Bonus thread: **Krystal Warren (`ACC01167-d6ca`)** needs about $400k cash for a house closing in March but is
almost all in TSLA, META, AMZN, NFLX and VTI; a sharp drop in those names matters more to her than to most.

## Gotchas

- Tickers are **keyword** fields and case-sensitive (`NVDA`, not `nvda`). Berkshire is `BRK.B`.
- `weight_pct` is the % of the client's **total** portfolio (holdings + cash). `total_portfolio_value` = sum of
  `market_value` + `cash_balance`.
- **Prices are an approximate snapshot** near the data's base date, not live quotes. For "how much did it
  move today", use the web (Exa), not `wealth-assets.price`.
- Bonds use generic symbols (`US_T_BOND_10YR`, `US_TIPS_5YR`, `US_MUNI_BOND`); bond `price` is per 100 face value.
  Corporate and international bonds exist in `wealth-assets` but nobody holds them.
- ETF constituents are **not** in the data. Look-through exposure (NVDA inside SMH or QQQ) has to come from the
  web or a small table in your app.
- `symbols_mentioned` is extracted by pattern matching and can miss a mention; use hybrid search on
  `note` + `note_semantic` for anything important, filtered by `client_id` or `advisor`.
- House Views are opinion, written without facts or numbers. Never present them as news; use Exa for what happened.
- All dates are shifted by the sandbox loader so the newest docs land near "today"; filter with relative ranges
  (`now-14d`), not fixed dates.
- WBA (taken private) and EA (take-private announced) were dropped from the source asset list; AMD, ORCL, NFLX,
  MRK, ABBV, VZ, SCHD, TLT and BND were added.
