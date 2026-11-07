# M5 Customer Radar: data guide

Wrenly Home is a **fictional** US smart-home company. All reviews, tickets, ideas and survey answers are
synthetic. Competitor brands (Ring, Google Nest, Arlo, Eufy, Wyze, Ecobee, Aqara, Philips Hue, TP-Link Tapo,
SwitchBot, Reolink, Eve) and routers/platforms (eero, Orbi, Deco, Apple Home, Home Assistant) are real, and
they appear only as customers' own experiences. Check anything about a competitor on the live web with Exa.

## Indices

| Index | Docs | What it is |
|---|---|---|
| `radar-products` | 20 | The Wrenly catalog: cameras, doorbells, lock, thermostat, hub, plugs, bulbs, sensors, the app and the Protect plan |
| `radar-reviews` | 700 | Star reviews from the Wrenly store, marketplaces and retail partners |
| `radar-tickets` | 700 | Support tickets: customer message, category, severity, status and agent resolution |
| `radar-feature-requests` | 250 | Community ideas board posts with votes and status |
| `radar-nps` | 450 | NPS survey scores (0-10) with the verbatim answer to "why that score?" |

Total: 2,120 docs, about 1.3 MB.

## Key fields

Semantic fields are `semantic_text` (Jina v5 default). Each one gets a copy of its `text` sibling, so you can
run BM25 on the original and semantic search on `_semantic`, and fuse them with an `rrf` retriever.

**radar-products**
- `id` keyword (for example `WR-DB-BAT2`, the join key), `name` text + `name.keyword`
- `category` keyword: `camera_indoor`, `camera_outdoor`, `doorbell`, `lock`, `climate`, `hub`, `plug`, `lighting`, `sensor`, `app`, `subscription`
- `price` scaled_float, `launch_date` date, `firmware_version` keyword (app version for `WR-APP`)
- `power` keyword (`battery`, `wired`, `hardwired`, `n/a`), `connectivity` keyword array (`wifi-2.4ghz`, `zigbee`, `wrenlink-900mhz`, `bluetooth`, `ethernet`), `works_with` keyword array
- `description` text, **`description_semantic`**

**radar-reviews**
- `id`, `product_id`, `product_name` keyword; `date` date; `rating` integer 1-5
- `title` text + `title.keyword`; `text` text, **`text_semantic`**
- `channel` keyword (`wrenly_store`, `marketplace`, `retail`), `reviewer_handle` keyword, `verified_purchase` boolean, `helpful_votes` integer

**radar-tickets**
- `id`, `product_id`, `product_name` keyword; `date` date
- `category` keyword: `Battery & Power`, `Billing & Subscription`, `Notifications & Alerts`, `Setup & Wi-Fi`, `Integrations`, `Video & Recording`, `Motion Detection`, `Hardware`, `Account & Login`, `Shipping & Returns`
- `severity` keyword (`low`, `medium`, `high`, `urgent`), `status` keyword (`open`, `pending`, `solved`, `closed`), `channel` keyword (`email`, `chat`, `phone`, `in_app`)
- `subject` text + `subject.keyword`; `body` text, **`body_semantic`**; `resolution` text (empty string unless solved/closed)

**radar-feature-requests**
- `id`, `product_id`, `product_name` keyword; `area` keyword (`Integrations`, `Cameras`, `Doorbells`, `Locks`, `Climate`, `Hub`, `Lighting & Plugs`, `Sensors`, `App`, `Subscription`)
- `date` date, `votes` integer, `comments` integer, `status` keyword (`new`, `under_review`, `planned`, `not_planned`, `shipped`)
- `title` text + `title.keyword`; `description` text, **`description_semantic`**

**radar-nps**
- `id`, `product_id` (the customer's main device), `product_name` keyword; `date` date; `score` integer 0-10
- `category` keyword (`promoter` 9-10, `passive` 7-8, `detractor` 0-6), so NPS = %promoter - %detractor
- `segment` keyword (`New (under 90 days)`, `Established`, `Power user`), `plan` keyword (`Protect Plus`, `Protect Basic`, `No plan`), `survey` keyword (`quarterly_relationship`, `post_support`)
- `verbatim` text, **`verbatim_semantic`**

## Sample docs

```json
{"id": "WR-DB-BAT2", "name": "Wrenly Video Doorbell Battery (2nd Gen)", "category": "doorbell", "launch_date": "2025-02-11", "price": 129.99, "firmware_version": "2.5.9", "power": "battery", "connectivity": ["wifi-2.4ghz"], "works_with": ["Alexa", "Google Assistant"], "description": "Battery or wired video doorbell with head-to-toe 1:1 video, package detection and quick replies. Removable 6,000 mAh battery. Recording and package alerts require Wrenly Protect."}
{"id": "rev-0496", "product_id": "WR-SEN-LEAK", "product_name": "Wrenly Water Leak Sensor", "rating": 2, "date": "2026-10-22T11:26:00Z", "title": "warning came too late", "text": "This was my first smart sensor and it didn't really help me. The battery died without me knowing and it only sent a warning after the pipe under my sink already leaked everywhere.", "channel": "wrenly_store", "reviewer_handle": "diy.muffin30", "verified_purchase": true, "helpful_votes": 0}
{"id": "tkt-0625", "product_id": "WR-APP", "product_name": "Wrenly Home app", "date": "2026-10-29T06:27:00Z", "category": "Notifications & Alerts", "severity": "high", "status": "solved", "channel": "email", "subject": "slow leak sensor alert", "body": "Hey there! I had a little bit of a water scare in the laundry room today. My leak sensor worked, but the alert didn't pop up on my phone until 6 minutes after the floor was already wet. Is there a setting I should change to make the 5.0 app faster?", "resolution": "The agent confirmed a known latency issue with the 5.0 notification service and provided a credit for one month of Protect Plus."}
{"id": "fr-0076", "product_id": "WR-BLB-A19", "product_name": "Wrenly Color Bulb A19 (2-pack)", "area": "Integrations", "date": "2026-06-30T02:21:00Z", "votes": 584, "comments": 66, "title": "Hub 2 as a Matter bridge?", "description": "I started with some TP-Link Tapo stuff and then got these bulbs for the dining room. I really wish the Hub 2 acted as a Matter bridge so I could see everything in Google Home without the extra steps. ...", "status": "under_review"}
{"id": "nps-0315", "product_id": "WR-CAM-OW1", "product_name": "Wrenly Cam Outdoor Wired 2K", "date": "2026-10-22T10:08:00Z", "score": 0, "category": "detractor", "segment": "Established", "plan": "No plan", "survey": "quarterly_relationship", "verbatim": "The video quality is really poor when the sun is hitting the front of the house in the afternoon. Everything just looks like a white blob and I can't see who is walking up the driveway at all."}
```

## Join keys

- `product_id` in reviews, tickets, feature requests and NPS → `radar-products.id`. `product_name` is copied onto every doc for display.
- Join everything else by theme, using semantic search across the four `_semantic` fields plus `date` buckets. There is no
  theme or label field; finding the themes is the job.

## Timeline (as generated; the loader shifts every date so the newest doc lands near today)

The data covers 2026-02-01 to 2026-10-31, and the newest doc is 2026-10-31. Counting back from the newest doc:
- **~26 days before:** Wrenly emails customers that Wrenly Protect prices are going up.
- **~19 days before:** the new prices take effect. Protect Basic goes from $3.99 to $5.99 per camera per month, and Protect Plus from $9.99 to $14.99 per month.
- **~12 days before:** Wrenly Home app 5.0 ships with a redesigned home screen and a new notification service.
- **~4 days before:** app 5.0.2 ships, and it doesn't fully fix the lag.
- **The last ~3 weeks:** nights drop below freezing in northern states.

## Stories in the data

1. **Notification delays since app 5.0 (sharpest rise).** `Notifications & Alerts` tickets run about 2 per fortnight
   from February to September, then jump to 78 in the last ~2 weeks. Doorbell rings arrive after the visitor has left, alerts come in
   bursts and live view spins. The scary detail is that **water-leak sensor alerts arrive minutes late** (`WR-SEN-LEAK`, several
   `urgent` tickets). The idea "Bring back the old notification speed" already has about 380 votes. About 80% of them are still
   `open` or `pending` (a known issue, escalated). Public angle: how competitors and Reddit describe doorbell and alert latency.
2. **Protect price increase backlash.** `Billing & Subscription` tickets go from about 1 per fortnight to 20 in the email week and 55
   after the price change. **NPS falls from about +1 (Feb-Sep) to about -44 (October)**, driven by Protect Basic/Plus detractors doing
   the math for 3 to 5 cameras.
3. **No local video storage without a subscription (the best "a competitor fixed it" answer).** A steady trickle all year, then a rise
   after the price increase. Customers ask for a microSD slot, a base station, USB recording on the hub, or RTSP for a NAS, Home Assistant or Frigate. They name Eufy,
   Wyze, TP-Link Tapo, Reolink and Aqara as brands they or friends use with local storage. Use Exa for "security camera local storage no
   subscription" and match it against these reviews and ideas.
4. **Battery life collapses in the cold (seasonal).** A small cluster in Feb-Mar, near silence over the summer, then a surge in the
   last 3 weeks. `Battery & Power` tickets go from about 2 per fortnight to 60. This hits `WR-DB-BAT2`, `WR-CAM-OB2` and `WR-LCK-2`, with messages like "charging
   paused: temperature", "4 months turned into 10 days" and a sluggish lock bolt. Customers mention Ring, Arlo, Nest and Eufy.
5. **No Matter/Thread support (chronic, highest-voted).** It isn't spiking, but 9 of the top 10 ideas by votes are in the `Integrations`
   area: Matter for the lock, Hub 2 as a Matter bridge, a Thread radio and a Home Assistant integration (up to about 770 votes). Their status is always
   `under_review` or `not_planned`. `WR-HUB-2` has no Thread radio. Customers point to Aqara, Eve, SwitchBot, Philips Hue and Nest.

**Control theme: 2.4 GHz-only Wi-Fi setup pain.** This is the largest single complaint in tickets over the whole period (`Setup & Wi-Fi` is
the biggest category from Feb to Sep): mesh routers with one combined network name, hotspot timeouts, splitting SSIDs on eero/Orbi/Deco.
It is flat, though, not rising. A great radar shows it as **chronic** and doesn't confuse it with the October spikes.

## Gotchas

- **All sources are denser in the last 2 weeks by design** (so "what changed recently" has data). Compare a theme's **share** of
  feedback, or its rate against the Feb-Sep baseline, not raw counts.
- No theme label field exists. Ticket `category` helps but is noisy, because ordinary tickets use the same categories.
- `product_id`, `category`, `status`, `severity`, `area`, `plan`, `segment` and `channel` are `keyword`: filter on exact values
  (case-sensitive, for example `Notifications & Alerts`).
- `firmware_version` is a `keyword`, not a `version` type.
- `resolution` is an empty string on open and pending tickets.
- The NPS `category` is precomputed. Compute NPS as `%promoter - %detractor`, not as an average score.
- Competitor mentions are customer opinions, not facts. Verify on the web before your app claims a competitor "fixed" something.
- `launch_date` is also a date field, so the loader shifts it along with `date`.
