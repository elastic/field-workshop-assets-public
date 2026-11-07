# M4 Pre-Call Brief: "Walk in knowing what changed"

**You are:** an account executive at Brindlewave, a (fictional) data reliability SaaS vendor (Pipelines, Flows, Lineage, Quality).

**The situation:**
You carry 40 big accounts, and you have a meeting with one of them tomorrow.
Your CRM knows what they told you. The news knows what they announced since.
Nobody has joined the two, so you walk in blind every time.

> **Real company names, not real events.** The accounts are real public companies so live web search has something to find. Every call note, deal, ticket, project codename and competitor evaluation in this data is made up: none of it happened. No real people appear; contacts are roles only.

**Your private data (Elastic):**
- `accounts-crm`: one record per account: ticker, industry, stage, ARR, renewal date, health, champion role, account summary (40 docs)
- `accounts-opportunities`: open and closed deals with stage, amount, close date and next step (120 docs)
- `accounts-call-notes`: what each account told us on calls over the last ~10 months: priorities, project codenames, competitors, follow-ups (678 docs)
- `accounts-tickets`: support tickets they filed against Brindlewave, with priority and status (431 docs)

**The public world (Exa):** company news, executive changes, earnings and investor-day themes, job posts (what they are hiring for), product launches, new sites and markets, strategy announcements. Search by company name or ticker, restricted to the last few weeks.

**💰 The money question:** "I meet <account> tomorrow. What changed publicly since our last call, and how does it connect to what they told us?"

**Try asking Claude:**
1. Private: "Which accounts have open P1 tickets and a renewal in the next 60 days?"
2. Public: "What has Eli Lilly announced about new manufacturing sites this year?"
3. Join: "I meet Walmart tomorrow. What have they said publicly about AI agents since our last call, and how does it fit Project Northstar?"

**Starter prompt:**
```
Read DATA.md. Build me a "Pre-Call Brief" web app at localhost:3000. I pick an account from a list
(sorted by renewal date). The app shows: our CRM record, open opportunities, the last 5 call notes and
any open tickets from Elastic, then calls Exa for news about that company since our last call date.
An LLM writes a one-page brief: what changed publicly, how it connects to what they told us (cite call
dates), risks on our side, and 3 questions to ask tomorrow. Link every public claim to its source.
```

**Checkpoints:**
- **C1 (private search):** pick an account and see its CRM record, open opps, recent call notes and open tickets; a hybrid search box finds "consolidating vendors" across all call notes.
- **C2 (public meets private):** the app pulls live Exa news for the account, limited to dates after our last call.
- **C3 (the money question):** one click produces a brief that ties at least one public development to something specific the account told us (a codename, a priority, a role), with source links.

**Stretch goals:**
1. A "renewal radar" page: renewals in the next 90 days ranked by risk (health, open P1/P2 tickets, sentiment of the last calls), each with a one-line public news check.
2. Champion watch: when Exa finds executive changes at an account, flag accounts where our champion's role may be affected and draft a re-engagement email.
3. Competitive pulse: for accounts whose notes mention a competitor, search the web for that competitor's recent launches and suggest a talk track.

**What great looks like:** an account picker on the left; on the right a brief with three columns that line up: "What they told us" (dated call notes), "What changed publicly" (dated news with links), and "So what" (risks, questions, next step). The renewal date and open P1 count are visible at a glance.
