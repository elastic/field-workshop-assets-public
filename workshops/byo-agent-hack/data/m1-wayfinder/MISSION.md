# M1 Trail-Ready Promo Desk: "What do we put on the endcap this week?"

**You are:** a merchandiser at Wayfinder Supply Co., a (fictional) outdoor retailer with stores in Denver, Boulder, Salt Lake City, Seattle, Portland, the Bay Area and Boston, plus online.

**The situation:**
- Every Monday you pick what each store promotes that week, and Colorado is your biggest region.
- Your own data knows what sells, what comes back and what customers complain about, but not what is happening outside.
- The outside world moves fast: heat waves, early snow, wildfire smoke, trails closing and reopening, recalls, and competitor launches from REI, Patagonia, Arc'teryx and friends.

**Your private data (Elastic):**
- `wayfinder-products` (139): the catalog: title, brand, category, subcategory, price, tags, rating.
- `wayfinder-reviews` (1,148): star ratings and review text, with product and date.
- `wayfinder-returns` (352): returns by store with a reason code, the return-desk note and the refund.
- `wayfinder-sales` (598): weekly units, revenue and on-hand inventory per store and product for the last 26 weeks, with store managers' notes.
- `wayfinder-stores` (8): each store's city, location and the real trails its customers head to.

**The public world (Exa):** weather forecasts and heat or smoke advisories for a city, trail reopenings and closures near each store, gear recalls, what is trending in hiking and backpacking this season, and competitor launches and promos.

**💰 The money question:** "A heat wave is forecast for Colorado and two trails just reopened. What do we promote in Denver this week, and what do our own reviews warn about?"

**Try asking Claude:**
1. Private: "Which products are selling faster in Denver and Boulder over the last 4 weeks than before, and are any about to run out?"
2. Public: "What trails near Denver and Boulder reopened recently, and what is the weather forecast for the Front Range this week?"
3. Join: "For the hot-weather gear that is rising in Denver, what do our reviews and returns warn about, and which competitor products are people talking about right now?"

**Starter prompt:**
> Read DATA.md, then build me a "Weekly Promo Planner" web app. For a store I pick (default Denver), show which products are rising in wayfinder-sales over the last 4 weeks and their weeks of supply, pull the top review complaints and return reasons for each from wayfinder-reviews and wayfinder-returns (hybrid search on the _semantic fields), and search Exa for this week's local weather, trail reopenings near that store's nearby_trails, and gear news. Recommend 3 products to promote and 1 to avoid, with the reasons. Put it on one page at localhost:3000.

**Checkpoints:**
- **C1 (private search):** search "my water bladder leaked when it got hot" and get SummitFlow reviews and returns, even when they say "seam weeping" or "bite valve drip" instead of "leak".
- **C2 (public meets private):** next to a store, show live Exa results (forecast, trail status, recalls or competitor launches) beside its own sales trend and nearby trails.
- **C3 (the money question):** a Denver promo plan for this week: 3 products to push (with the sales signal and the review praise), 1 to avoid or fix first (with the review and return evidence), and the public reasons (heat, trails), all with sources.

**Stretch goals:**
1. A stock check: flag any promo pick with under 1 week of supply and suggest a transfer from a store that has too many.
2. A store picker that reruns the plan for Boulder, Salt Lake City or Seattle, using each store's nearby trails and local forecast.
3. A "draft the store email" button that writes a short note to the store manager with the picks, the warnings and the links.

**What great looks like:** a planner page for Denver that reads like "Push SustainFlow Reservoir and Pathfinder Trail Shoes (size up a half), restock Stratus Sun Hoodie from Boulder, avoid SummitFlow until the leak is fixed", each pick with a sales sparkline, a customer quote, and live web links for the heat forecast and trail news.
