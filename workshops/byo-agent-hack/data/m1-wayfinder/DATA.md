# M1 Wayfinder data: read this first

Wayfinder Supply Co. is a fictional outdoor retailer. Its products, reviews, returns, sales and store notes are
synthetic. The trails, cities, weather and competitor brands they mention are real, so live web results (Exa)
can land on them. Total: 2,245 docs across 5 indices.

| Index | Docs | One line |
|---|---|---|
| `wayfinder-products` | 139 | The catalog: title, brand, category, subcategory, price, tags, rating |
| `wayfinder-reviews` | 1,148 | Customer reviews: rating, headline, text, product, date |
| `wayfinder-returns` | 352 | Returns: store, reason code, the return-desk note, refund, date |
| `wayfinder-sales` | 598 | Weekly units, revenue and on-hand stock per store x product (26 weeks), with manager notes |
| `wayfinder-stores` | 8 | 7 stores + online: city, geo location, real nearby trails, merchandising notes |

## Key fields

**wayfinder-products**
- `id` (keyword, e.g. `WF-CAM-TEN-02061577`), `title` (text + `title.keyword`), `brand`, `category`, `subcategory`, `tags` (keyword)
- `description` (text) -> **`description_semantic`** (semantic_text)
- `price` (scaled_float), `average_rating` (float), `review_count` (integer): both computed from the reviews in this index

**wayfinder-reviews**
- `product_id` (keyword, join key), `product_title` (text + `.keyword`), `category`, `subcategory`, `user_id` (keyword)
- `rating` (integer 1-5), `title` (text, the review headline), `text` (text) -> **`text_semantic`** (semantic_text)
- `verified_purchase` (boolean), `date` (date)

**wayfinder-returns**
- `product_id`, `product_title`, `category`, `subcategory`
- `store_id`, `store_city`, `region`, `channel` (`in_store` / `online`) (keyword)
- `reason_code` (keyword): `defect_zipper`, `defect_leak`, `fit_size`, `too_warm`, `defect_other`, `quality_wear`, `damaged_in_transit`, `not_as_described`, `wrong_item`, `changed_mind`, `gift_return`
- `reason_text` (text) -> **`reason_text_semantic`** (semantic_text)
- `resolution` (`refund` / `exchange`), `refund_amount` (scaled_float, 0 for exchanges), `item_condition` (keyword), `date` (date)

**wayfinder-sales** (one doc per store x product x week)
- `date` (date): the Monday the week starts; 26 weeks, newest week = the last full week
- `store_id`, `store_city`, `region`, `product_id`, `product_title`, `category`, `subcategory`
- `units_sold` (integer), `revenue` and `avg_price` (scaled_float), `promo_active` (boolean)
- `on_hand_end` (integer, units left at week end), `weeks_of_supply` (float, on hand / average of the last 4 weeks' units)
- `note` (text, on ~75 docs only) -> **`note_semantic`** (semantic_text)

**wayfinder-stores**
- `store_id` (keyword, join key), `name` (text + `.keyword`), `city`, `state`, `region`, `format` (keyword)
- `location` (geo_point; missing on the online store), `nearby_trails` (text + `.keyword`, an array of real trail names)
- `trail_notes` (text) -> **`trail_notes_semantic`** (semantic_text)

## Join keys
- `product_id` links products, reviews, returns and sales.
- `store_id` (and `store_city`) links stores, returns and sales.
- Store cities: `Denver`, `Boulder`, `Salt Lake City`, `Seattle`, `Portland`, `Bay Area`, `Boston`, `Online`.
  Regions: `Colorado`, `Utah`, `Pacific Northwest`, `California`, `New England`, `Online`.

## Sample docs (one per index)
```json
{"id": "WF-CAM-TEN-02061577", "title": "Wayfinder Supply Horizon 3-Season Tent", "brand": "Wayfinder Supply", "description": "Discover the Wayfinder Supply Horizon 3-Season Tent, engineered for reliable performance and comfort...", "category": "Camping", "subcategory": "Tents - 3 Season", "price": 147.45, "tags": ["family", "professional"], "image_url": "https://storage.googleapis.com/wayfinder_supply_co/products/WF-CAM-TEN-02061577.jpg", "average_rating": 3.41, "review_count": 37}
{"id": "rv-082b7377b024", "product_id": "WF-CAM-TEN-30BD9DBB", "product_title": "Wayfinder Supply Summit Seeker 3-Season Tent", "category": "Camping", "subcategory": "Tents - 3 Season", "user_id": "FourteenerPilgrim934", "rating": 5, "title": "Reliable backpacking partner", "text": "Took this out for a 20-mile loop in the Uintas this August and it performed flawlessly. ...", "verified_purchase": true, "date": "2026-08-24T09:02:03Z"}
{"id": "ret-00347", "product_id": "WF-CAM-TEN-02061577", "product_title": "Wayfinder Supply Horizon 3-Season Tent", "category": "Camping", "subcategory": "Tents - 3 Season", "store_id": "bou-01", "store_city": "Boulder", "region": "Colorado", "channel": "in_store", "date": "2026-10-31T12:29:26Z", "reason_code": "defect_zipper", "reason_text": "Main door slider split after 4 nights near Indian Peaks. Teeth won't mesh at all now. This is the 4th one this month with the same failure; ...", "resolution": "refund", "refund_amount": 147.45, "item_condition": "defective"}
{"id": "sale-den-01-WF-APP-SUN-4CA28E04-2026-10-19", "date": "2026-10-19T00:00:00Z", "store_id": "den-01", "store_city": "Denver", "region": "Colorado", "product_id": "WF-APP-SUN-4CA28E04", "product_title": "Wayfinder Supply Stratus Ultralight Sun Hoodie", "category": "Apparel", "subcategory": "Sun Protection", "units_sold": 5, "revenue": 2198.5, "avg_price": 439.7, "promo_active": false, "on_hand_end": 0, "weeks_of_supply": 0.0, "note": "Sold through by Wed. Customers at Red Rocks asking for these. Reorder ASAP."}
{"id": "bou-01", "store_id": "bou-01", "name": "Wayfinder Supply Co. Boulder (Pearl St)", "city": "Boulder", "state": "CO", "region": "Colorado", "format": "standard", "nearby_trails": ["Royal Arch (Chautauqua)", "Mount Sanitas", "Green Mountain", "Bear Peak", "First and Second Flatiron", "Walker Ranch", "Brainard Lake"], "trail_notes": "The Boulder vibe is high-intensity right now with trail runners crushing Mount Sanitas and Bear Peak daily. ...", "location": {"lat": 40.0176, "lon": -105.2797}}
```
(Long text is cut with `...` here; the real docs have the full text.)

## Stories in the data
What a great app finds. Product ids in brackets.

1. **The Horizon tent's zipper keeps failing** [`WF-CAM-TEN-02061577`]. 32 `defect_zipper` returns (21 of its 34 returns in the last 30 days, from every region) and a run of recent reviews about the door slider splitting. Older reviews still praise the space for families. Average rating 3.41 versus 4.06 for the Summit Seeker. Promote it only after the zipper is sorted.
2. **The SummitFlow hydration system leaks in the heat; the cheap SustainFlow doesn't** [`WF-HIK-HYD-084995B5` vs `WF-HIK-HYD-A8718303`]. 34 `defect_leak` returns, mostly Denver, Boulder and Salt Lake City, in summer and again in the last 2 weeks; reviews mention hot cars, 90 F days, the seam by the hose port and the bite valve. The $80 SustainFlow Reservoir has 0 returns and reviews that say "no leaks in desert heat". In a heat wave, push SustainFlow, not SummitFlow.
3. **Colorado demand is rising and Denver is out of the best sun hoodie** [`WF-APP-SUN-4CA28E04`]. In Denver and Boulder, hydration, sun hoodies, the Savannah Vent cooling shirt, the Summit Seeker tent and Pathfinder trail shoes all climb over the last 4 weeks while Salt Lake City, Seattle and the Bay Area taper off for fall. Denver sold out of the Stratus Ultralight Sun Hoodie (0 on hand for the last 2 weeks, notes say "reorder ASAP") while Boulder sits on 100+ units (about 10 weeks of supply): transfer before promoting. The TrailBlazer HorizonGuard Sun Hoodie [`WF-APP-SUN-560944C7`] is the wrong backup: 14 `too_warm` returns and reviews that say it runs hot above 85 F.
4. **Trail shoes ride the trail crowd, but run small** [`WF-HIK-TRA-8C9117AE`]. Pathfinder Ultralight Trail Shoes jump in Boulder (about 4x) and Denver (about 3x) in the last 4 weeks; manager notes and the Boulder store's trail_notes tie them to Mount Sanitas, Green Mountain, Bear Peak and Royal Arch. Reviews and 22 `fit_size` returns (mostly exchanges) say they run about a half size small. When Exa says a nearby trail reopened, promote them with a "size up a half" tip.
5. **The ultralight tent trend points to the wrong tent for a heat wave** [`WF-CAM-TEN-57250EC4` vs `WF-CAM-TEN-30BD9DBB`]. The only "UL" tent, the TrailBlazer Apex 4-Season UL ($734), has 10 `too_warm` returns and summer reviews about stuffiness and condensation. The Summit Seeker 3-Season Tent ($202) is light, has lots of mesh, sells steadily in Colorado, averages 4.06 stars and has 1 return. That is the tent to promote.

**Warm-up (challenge 02):** "What do our customers say about the Horizon 3-Season tent?" hits story 1 (praise: roomy family tent; complaints: the door zipper, plus a few about leaks in rain and feeling cramped). "Which of our tents should we promote given what's trending?" should land on the Summit Seeker 3-Season (story 5).

## Gotchas
- **Dates are relative.** The data was generated around 2026-11-01; the loader shifts every `date` field so the newest docs land near today. Use relative ranges (`now-14d`, `now-4w`), never hard-coded dates.
- `wayfinder-sales.date` is a week start (Monday, midnight UTC). For "last 4 weeks vs before", compare the newest 4 weeks with the 4 before them per `store_id` + `product_id`.
- `store_city`, `reason_code`, `region`, `category`, `subcategory` and `product_id` are **keyword** fields: exact, case-sensitive values (`"Denver"`, not `"denver"`). Use `product_title.keyword` / `title.keyword` for exact title matches.
- Product titles have odd punctuation from the source catalog (`Alpine Edge | SummitFlow Hydration System`, `Wayfinder Supply: ...`). Filter by `product_id`, not by title.
- Two tents share a family name: the Summit Seeker 3-Season Tent (`WF-CAM-TEN-30BD9DBB`, $202) and the Summit Seeker **Lite** 3-Season Tent (`WF-CAM-TEN-6ADFB523`, $96). The stories are about the first one.
- Catalog prices come from the reused synthetic source and some are unrealistic (for example a $7,000 bike helmet). Don't build stories on price alone.
- Sales cover 23 store x product series for hot-weather and trail gear, not the whole catalog. Most series are in Denver and Boulder.
- `note` exists on only ~75 sales docs; `location` is missing on the online store.
- Original catalog reviews are short and upbeat; the specific, story-bearing reviews are newer, so sort or filter by `date` when you want what changed.
- `semantic_text` fields (`*_semantic`) are for semantic or hybrid queries only; show the original text field to users.
