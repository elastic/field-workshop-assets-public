# M4 Pre-Call Brief: data guide

You are an account executive at **Brindlewave**, a fictional data reliability SaaS vendor. Its modules are
Pipelines (pipeline observability), Flows (orchestration), Lineage and Quality, and it runs a collector agent
called `bw-agent`. The CRM covers 40 accounts.

> **Real company names, not real events; no real people.** The accounts are real public
> companies (real tickers and websites) so that live web search has something to find. Every call note,
> deal, ticket, project codename and competitor evaluation is made up: none of it happened. Never present
> anything from these indices as a fact about the real company. Customer contacts appear only as roles ("their VP of Data
> Platform"), never by name. The `account_owner` and `owner` values are fictional Brindlewave sales reps.
> Nothing here says anything about what really happened at these companies.

Base date is 2026-11-01. The sandbox loader shifts every top-level date field so that the newest document
lands near today. Dates cover Dec 2025 to Oct 2026, with more activity in the last few weeks.

## Indices

| Index | Docs | What it holds |
|---|---|---|
| `accounts-crm` | 40 | One record per account: ticker, industry, stage (28 customers, 12 prospects), ARR, renewal date, health, champion role, competitors, open ticket counts, and a prose summary |
| `accounts-opportunities` | 120 | Deals (Renewal, Expansion, New Business): stage, amount, close date, products, and a prose next step |
| `accounts-call-notes` | 678 | Call notes from Dec 2025 to Oct 2026: call type, attendee roles, sentiment, topics, competitors mentioned, prose notes |
| `accounts-tickets` | 431 | Support tickets the accounts filed against Brindlewave: priority P1 to P4, status, component, product version, title and body |

Total: 1,269 docs, about 1.2 MB.

## Key fields

**accounts-crm**
- `id` (keyword, such as `acct-lly`): the join key. `company` (text, with a `company.keyword` sub-field), `ticker`, `exchange`, `website` (keyword; useful for Exa domain filters)
- Filters (keyword): `industry`, `hq_country`, `region` (NA/EMEA/APAC), `segment`, `stage` (customer/prospect), `health` (green/yellow/red), `account_owner`, `products`, `champion_role`, `competitors`
- `arr` (scaled_float, 0 for prospects), `open_ticket_count`, `open_p1_count` (integer)
- Dates: `renewal_date` (null for prospects), `customer_since`, `last_contact_date` (the date of the account's most recent call)
- Semantic: `summary` (text) is copied to **`summary_semantic`** (semantic_text)

**accounts-opportunities**
- `id`, `account_id`, `account` (keyword); `name` (text, with a `name.keyword` sub-field)
- Filters (keyword): `type`, `stage` (Discovery, Evaluation, Proposal, Negotiation, Closed Won, Closed Lost), `forecast_category`, `products`, `owner`
- `amount` (scaled_float), `probability` (integer)
- Dates: `created_date`, `close_date`
- Semantic: `next_step` (text) is copied to **`next_step_semantic`**

**accounts-call-notes**
- `id`, `account_id`, `account` (keyword)
- Date: `date`
- Filters (keyword): `call_type` (QBR, exec sync, technical deep dive, support escalation, renewal discussion, discovery, and so on), `attendees_roles` (their side), `our_attendees`, `sentiment` (positive/neutral/concerned), `topics`, `competitors_mentioned`
- Semantic: `notes` (text) is copied to **`notes_semantic`**

**accounts-tickets**
- `id`, `account_id`, `account` (keyword); `title` (text, with a `title.keyword` sub-field)
- Filters (keyword): `priority` (P1 to P4), `status` (open, in progress, pending customer, resolved, closed), `component`, `reported_by_role`
- `product_version` uses the **`version`** type (Brindlewave 5.0.3 to 5.4.0), so a range query such as `>= 5.4.0` works
- Dates: `opened_date`, `updated_date`, `resolved_date` (null while a ticket is open)
- Semantic: `body` (text) is copied to **`body_semantic`**

## Join keys
- `account_id` in opportunities, call notes and tickets equals `id` in `accounts-crm`.
- `account` holds the exact `company` string, so you can filter by name without a lookup.
- For the public side, search Exa with `company`, `ticker` or `website`, limited to dates after `last_contact_date`.

## Sample docs (prose truncated)
```json
{"id": "acct-lly", "company": "Eli Lilly", "ticker": "LLY", "exchange": "NYSE", "industry": "Pharma", "hq_country": "US", "region": "NA", "website": "lilly.com", "segment": "Enterprise", "account_owner": "Priya Raman", "stage": "customer", "arr": 1120000.0, "products": ["Pipelines", "Quality"], "health": "green", "renewal_date": "2027-05-10T17:00:00Z", "customer_since": "2022-08-17T00:00:00Z", "last_contact_date": "2026-10-16T22:15:00Z", "champion_role": "Director of Manufacturing IT", "competitors": ["homegrown tooling", "Splunk"], "open_ticket_count": 3, "open_p1_count": 0, "summary": "Eli Lilly maintains a strong partnership with Brindlewave, utilizing the Pipelines and Quality modules to monitor critical batch records ..."}
```
```json
{"id": "opp-0056", "account_id": "acct-lly", "account": "Eli Lilly", "name": "Eli Lilly - Expansion (Project Meridian Site Packs)", "type": "Expansion", "stage": "Proposal", "probability": 50, "forecast_category": "Best Case", "amount": 640000.0, "created_date": "2026-06-16T15:00:00Z", "close_date": "2027-02-04T17:00:00Z", "products": ["Pipelines", "Quality"], "owner": "Priya Raman", "next_step": "Our AE will submit the final contract documentation to the CIO's office by mid-November 2026 ..."}
```
```json
{"id": "call-00306", "account_id": "acct-lly", "account": "Eli Lilly", "date": "2026-03-26T15:45:00Z", "call_type": "technical deep dive", "attendees_roles": ["their Director of Manufacturing IT", "their Manufacturing Systems Architect"], "our_attendees": ["our AE", "our SE"], "sentiment": "positive", "topics": ["project meridian", "bw-agent", "architecture"], "competitors_mentioned": ["homegrown tooling"], "notes": "Context: Technical deep dive following the initial proof-of-concept for Project Meridian ..."}
```
```json
{"id": "tkt-10276", "account_id": "acct-tgt", "account": "Target", "opened_date": "2026-10-07T16:00:00Z", "updated_date": "2026-10-14T01:00:00Z", "resolved_date": null, "priority": "P1", "status": "open", "component": "bw-agent", "product_version": "5.4.0", "reported_by_role": "Site Reliability Engineer", "title": "After upgrading to 5.4.0, bw-agent drops events under Kafka backpressure on store inventory feeds", "body": "Their Site Reliability Engineer reported a critical issue after upgrading to 5.4.0 ..."}
```

## Stories in the data
These are the planted threads a strong app should surface. The dates below are before the loader shift.

1. **Vendor consolidation: Unilever (`acct-ulvr`), yellow, renewal 2027-01-10.** In calls from late
   summer to 2026-10-22, the CIO's office describes "Project Clearwater", which aims to cut about 14 data and
   observability tools to 5 by mid-2027. Brindlewave is one of three options in its category, against Datadog
   and Databricks native monitoring. The renewal will be decided inside Clearwater, and they want a 3-year
   bundle. Public angle: Unilever's productivity and simplification programs, plus portfolio and
   leadership news.
2. **New sites: Eli Lilly (`acct-lly`), green.** Their Director of Manufacturing IT describes "Project
   Meridian": new manufacturing sites coming online in the US and Europe, starting with about four sites,
   each needing a "site pack" (Pipelines and Quality). There is a $640k expansion at Proposal, with budget
   expected in Q1. Public angle: Lilly's announcements of new manufacturing sites and investments, which
   should confirm the plan and timing.
3. **Renewal at risk: Target (`acct-tgt`), red, renewal 2026-12-15, ARR $1.45M.** After the October upgrade
   to Brindlewave 5.4.0, Target has **3 open P1 tickets**: bw-agent dropping Kafka events (opened 10-07),
   Lineage API timeouts (10-08) and duplicate runs from the Flows scheduler (10-17). There are also two open
   P2s. The calls on 10-09, 10-20 and 10-23 say the renewal depends on closing the P1s before the holiday
   code freeze, and that they asked Monte Carlo for a demo. Target is the only account with open P1s. Public
   angle: holiday season plans and leadership or strategy news. The problems are with Brindlewave's
   product, not Target's.
4. **Champion moved: Ford (`acct-f`), yellow.** On 2026-09-25 our champion, the Director of Data Platform,
   said they were moving to a new role. An incoming Head of Enterprise Data is reviewing every platform
   contract, so the $520k connected-vehicle expansion ("Project Velocity") is on hold. We have no exec
   sponsor and owe an ROI summary. Public angle: Ford executive and organization announcements. We only know
   roles, so the app should suggest who to re-engage.
5. **AI agents: Walmart (`acct-wmt`), green.** Their VP of Data Platform describes "Project Northstar", a
   program of AI agents for supply chain and replenishment that need data quality SLAs. Monte Carlo and
   Databricks Lakehouse Monitoring are also being evaluated. A 6-week Quality POC on 3 domains was agreed on
   2026-10-20, and the $900k opportunity is at Evaluation. Public angle: Walmart's public announcements
   about agentic AI.

Background noise: GM is red, and several accounts are yellow, with ordinary objections such as pricing per
pipeline or SAP connector depth. Many accounts mention competitors. Renewals for Nike (2026-11-23) and
Pfizer (2026-12-27) are also near.

## Gotchas
- `ticker`, `exchange`, `industry`, `stage`, `health`, `priority` and `status` are **keyword** fields, so
  match them exactly and with the right case (`"P1"`, `"open"`, `"Retail"`). Non-US tickers are home-market
  symbols: `HSBA`, `ULVR`, `AZN` (LSE), `LHA`, `VOW3` (XETRA), `NOVO-B` (CPH), `7203` (TSE), `QAN` (ASX).
- "Open" tickets means `status` in (`open`, `in progress`, `pending customer`). `resolved_date` is null on
  those tickets.
- Project codenames such as Clearwater, Meridian and Northstar are fictional and private. They will **not**
  appear on the web. Search the web for the underlying theme (new manufacturing sites, AI agents, vendor
  consolidation) instead.
- People are roles only. Do not ask the LLM to name the "Director of Data Platform": the app should map
  public exec news to the role and leave the person unnamed.
- `competitors_mentioned` lists only the vendors named in that note. Use `competitors` on the CRM record for
  the account-level view.
- For hybrid search, combine BM25 on `notes` with semantic search on `notes_semantic` using `rrf`. Search
  call notes by `account_id` and sort by `date` descending to get "since our last call".
