# Reference app: Bring Your Own Agent

This is the safety net for learners and the demo for presenters. One generic app runs every mission
from that mission's `reference.json`. It makes the workshop's point on one screen:

- **Elastic (teal):** what only you know (private indices, hybrid search)
- **Exa (amber):** what the world says right now (live web)
- **The answer:** joins both and cites every claim as `[P#]` (private) or `[W#]` (web). Click a citation
  chip to jump to its evidence card.

Node 22+, **zero npm dependencies** (`node:http`, global `fetch`, `fs`). No build step, no CDN.

## Run

```bash
node server.js --config ../data/m3-secops/reference.json            # http://localhost:3001
PORT=3005 node server.js --config ref.json --env /path/to/.env      # other port / env file
```

| Setting | Where | Notes |
|---|---|---|
| `PORT` | process env only | Default `3001`. Read from the process only, because the shared `.env` may hold the learner app's port. Binds `0.0.0.0` (`HOST` overrides). |
| `ES_URL`, `ES_API_KEY` | process env or `.env` | Required for private search. |
| `EXA_API_KEY` | process env or `.env` | Optional. Without it, the app shows "Run `set-exa-key <key>`". |
| `EXA_BASE_URL` | process env or `.env` | Default `https://api.exa.ai`. Used for tests. |
| `LLM_BASE_URL`, `LLM_API_KEY` | process env or `.env` | OpenAI-compatible gateway root, with or without `/v1`. Without them, the money question returns evidence only. |
| `LLM_MODEL` | process env or `.env` | Default `gemini-3.1-flash`. |

The `.env` file defaults to `~/workspace/.env` (override with `--env`). It's re-read whenever it changes,
so `set-exa-key` takes effect without a restart. A non-empty process env value wins over the file.
`reference.json` is also re-read when it changes. Keys are never logged or returned.

## API

| Route | What it does |
|---|---|
| `GET /api/config` | Title, persona, banner, money question, examples, indices (no secrets), `flags {elastic, exa, llm}` |
| `GET /api/search?index=&q=&size=10[&filter.<field>=v]` | Elasticsearch `rrf` over `multi_match` (title_field^2 + text_fields) and a `semantic` query on `semantic_field`, with `rank_window_size = max(50, size)` and `size ≤ 50`. With no `semantic_field`, it runs plain `multi_match`. With an empty `q`, it returns the newest docs (by `date_field`, or a date field found in the mapping). If the semantic part returns a 400, it falls back to keyword search and adds a `note`. |
| `GET /api/facets?index=` | `terms` aggregations for the index's `filters` (powers the filter dropdowns) |
| `GET /api/web?q=` | Exa `POST /search` (`type: auto`, highlights, text ≤ 800 chars, `category` from the config). Without a key it returns `{disabled:true, message}`. |
| `POST /api/answer {question}` | Runs the top 4 hits from each index and the Exa search in parallel, then calls the LLM with `money_prompt` as the system prompt and evidence labelled `[P1]…`/`[W1]…`. Returns `{answer, private, web, errors, timings, message}`. |

Upstream errors come back as `{error, service, upstream_status, hint}`, where the hint tells the learner
what to fix: a bad key, a missing index, an unreachable URL, or Exa/LLM limits. Timeouts are 15 s for ES,
20 s for Exa and 60 s for the LLM.

## Config (`reference.json`)

The schema is in `DATA-SPEC.md`. The app also accepts these optional keys:
- `banner` (string): a strip at the top of the page, such as "Not investment advice. Fictional clients."
- `indices[].date_field`: the field that sorts "newest" when the query is empty. If you leave it out, the app
  guesses from the mapping and prefers activity dates such as `last_contact_date` and `updated_date` over
  `renewal_date` or `close_date`. Set it when an index has more than one date field.

Display fields that are also `text_fields` are hidden on a card when the card already shows a snippet.
Long pill values are cut at 80 characters.

## Test (offline, no real services)

```bash
node test/smoke.js                                    # mocks + server.js + every endpoint (63 checks)
node test/validate-config.js ../data/*/reference.json # check configs against mappings/
```

`test/smoke.js` starts a fake Elasticsearch (it logs each request body and checks for `rrf` and
`rank_window_size >= size`), a fake Exa (via `EXA_BASE_URL`) and a fake OpenAI-compatible LLM. It runs
`server.js` against them with `test/test-reference.json` and covers these cases:
- hybrid, filters, newest-first and keyword fallback
- Exa on and off (the key is removed from `.env` while the server is running)
- no LLM configured, plus bad-key and unreachable-host errors
- no key appears in any response or in the server logs

To click through the UI against the mocks:

```bash
node test/mock-servers.js &   # ES :19200, Exa :19300, LLM :19400 (it prints the env to use)
printf 'ES_URL=http://127.0.0.1:19200\nES_API_KEY=test-es-key\nEXA_API_KEY=test-exa-key\nEXA_BASE_URL=http://127.0.0.1:19300\nLLM_BASE_URL=http://127.0.0.1:19400\nLLM_API_KEY=test-llm-key\n' > /tmp/mock.env
node server.js --config test/test-reference.json --env /tmp/mock.env
```

## Files

```
server.js                 HTTP server, ES / Exa / LLM clients, API
public/index.html         shell
public/app.js             UI (tabs, money question, citations, search, web)
public/style.css          light theme, Elastic-ish palette, responsive
test/mock-servers.js      fake ES + Exa + OpenAI-compatible LLM
test/smoke.js             end-to-end test
test/test-reference.json  test config (fictional m3-secops)
test/validate-config.js   offline config-vs-mapping checker
```
