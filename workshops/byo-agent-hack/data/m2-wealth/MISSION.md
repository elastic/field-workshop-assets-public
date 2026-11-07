# M2 Client Morning Brief: "Who needs a call before the market opens?"

**You are:** Priya Halloran, a financial advisor at Quillfeather Wealth Partners (a fictional firm), with 30 clients in your book.

**The situation:**
- It's 7:30 a.m. Earnings, guidance changes, analyst calls and macro data (rates, CPI, oil) hit overnight.
- Some of your clients own those names directly. Others own them through ETFs and don't know it. A few have asked you to call them first.
- You have 30 minutes to work out who to call and what to say.

**Your private data (Elastic):**
- `wealth-clients`: 150 fictional clients across 5 advisors, with advisor, risk profile, account type, age, portfolio value and written goals (150 docs)
- `wealth-holdings`: positions per client (up to 8 each): ticker, weight, market value, cost basis, unrealized gain, account type (1,170 docs)
- `wealth-advisor-notes`: CRM notes from calls, emails and meetings: worries, life events, standing instructions, "call me if..." requests (410 docs)
- `wealth-research`: house research: thematic outlooks plus "House View" notes on the most-held tickers and macro themes, each with a "How to talk to clients" section (130 docs)
- `wealth-assets`: the 190 stocks, ETFs and bonds clients can hold, with sector, approximate price and dividend yield (190 docs)

**The public world (Exa):** today's market news on the tickers your clients hold: earnings and guidance, analyst upgrades and downgrades, big price moves, plus macro (Fed rate decisions, CPI prints, oil and OPEC+). Real tickers, real news.

**💰 The money question:** "Which of my clients are exposed to today's news, and what should I say to each?"

**Try asking Claude:**
1. *Private:* "Which of Priya's clients have a standing instruction or asked to be called about a specific stock?"
2. *Public:* "What's the most important market news today for NVDA, AAPL, LLY, XOM and the Fed?"
3. *Join:* "For today's top 5 market stories, list every client of Priya's who holds the affected ticker, directly or through an ETF, sorted by how much it matters to them."

**Starter prompt:**
> Read DATA.md, then build me a web app called "Client Morning Brief". It takes an advisor name (default Priya Halloran), pulls that advisor's clients and holdings from Elasticsearch, uses Exa to find today's news on the tickers they hold plus macro news (Fed, CPI, oil), and matches the news to clients, including exposure through ETFs like QQQ, SMH, XLK and VOO. For each exposed client, show a card with the exposed holdings (weight and value), the news with source links, relevant snippets from their advisor notes (hybrid search on note_semantic), and 2-3 suggested talking points. Put clients with standing instructions or "call me" requests at the top. Show a permanent banner at the top of the page: "Not investment advice. Fictional clients for a workshop demo." Run it on localhost:3000.

**Checkpoints:**
- **C1 (private search):** Search the advisor notes in plain English ("clients worried about rate cuts", "asked to be called about news") and filter by advisor. Show client cards with their holdings.
- **C2 (public meets private):** Pull live Exa news for one ticker and list every client who holds it, with position size.
- **C3 (the money question):** The full morning brief: today's news → exposed clients (direct and via ETFs) → what their notes say → what to say to each, ranked by urgency.

**Stretch goals:**
- **ETF look-through:** use Exa (or a small table) to get top ETF constituents so NVDA news flags clients who only hold SMH/QQQ/XLK, then say "you own this through your fund".
- **Trigger watch:** parse standing instructions from notes ("sell half if NVDA drops 10%") and check today's move against them, with a big ACTION badge.
- **One-click draft:** generate a short email or call script per client in their voice and preference (contact_preference, risk_profile), ready to copy.

**What great looks like:** One screen: a "Call first" column with 3 to 5 clients flagged by standing instructions, each card showing the news headline with its link, the exposed position and its weight, the note that makes it urgent, and two plain-English talking points. Below it, every other exposed client ranked by dollar exposure. The disclaimer banner never scrolls away.
