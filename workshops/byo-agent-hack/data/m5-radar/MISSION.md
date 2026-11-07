# M5 Customer Radar: "What did they fix that we didn't?"

**You are:** a product manager at Wrenly Home, a (fictional) consumer smart-home company with ~20 devices: cameras, doorbells, a smart lock, a thermostat, a hub, plugs, bulbs, sensors and the Wrenly Home app.

**The situation:**
- Your planning review is Monday and leadership wants to know what to fix first.
- Feedback is spread across store reviews, support tickets, the community ideas board and NPS surveys, and October got noisy.
- Meanwhile Ring, Nest, Arlo, Eufy, Wyze, Aqara and friends keep shipping, and Reddit keeps comparing you to them.

**Your private data (Elastic):**
- `radar-products` (20): the Wrenly catalog: category, price, firmware/app version, connectivity, launch date.
- `radar-reviews` (700): star ratings and review text from the Wrenly store, marketplaces and retail partners.
- `radar-tickets` (700): support tickets with category, severity, status, the customer's message and the agent's resolution.
- `radar-feature-requests` (250): community ideas board posts with votes and status.
- `radar-nps` (450): NPS survey scores and verbatims with segment and Protect plan.

**The public world (Exa):** Reddit and forum threads (r/smarthome, r/homeassistant, r/Ring, r/eufy), competitor launches and firmware updates, press reviews and "best smart camera without a subscription" style roundups. Ask the web what competitors offer for the same pain your customers describe.

**💰 The money question:** "What are our customers complaining about that a competitor just fixed?"

**Try asking Claude:**
1. Private: "What are the top complaint themes in reviews and tickets from the last 3 weeks, and how does that compare with the summer?"
2. Public: "What are people on Reddit saying about smart cameras with local storage and no subscription?"
3. Join: "For our top 3 rising complaints, find what competitors offer for the same problem and how loudly our customers are asking for it."

**Starter prompt:**
> Read DATA.md, then build me a "Customer Radar" web app. Pull complaint themes from radar-reviews, radar-tickets, radar-feature-requests and radar-nps in Elastic (hybrid search on the _semantic fields), show which themes are rising over the last 4 weeks, and for each theme search Exa for what competitors and Reddit say about the same problem. Put it on one dashboard at localhost:3000.

**Checkpoints:**
- **C1 (private search):** search "camera stops working when it's freezing" and get cold-weather battery reviews and tickets for the outdoor camera, battery doorbell and smart lock, even when they never say "cold".
- **C2 (public meets private):** next to a theme from Wrenly data, show live Exa results (Reddit threads, competitor pages, press) about the same problem.
- **C3 (the money question):** a ranked radar of 3 to 5 themes, each with volume and trend from your data, the best customer quotes, and which competitors already address it, with links.

**Stretch goals:**
1. A trend sparkline per theme (weekly counts across all four sources) that makes the October spikes obvious.
2. Weight themes by money: Protect plan customers, detractor NPS scores, ticket severity and feature-request votes.
3. A "draft the PRD" button that writes a one-page brief for the top theme, citing ticket and review ids plus web sources.

**What great looks like:** a radar dashboard where the top rows read like "Notification delays since app 5.0: tickets up from ~2 to ~78 per fortnight" and "Protect price increase: NPS detractors spiking", each with customer quotes, a trend line, and a "competitors already do this" panel of live web results with links.
