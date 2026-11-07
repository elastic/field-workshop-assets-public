#!/usr/bin/env node
// Bring Your Own Agent: reference app.
// Private data in Elastic + live public web from Exa, joined into one answer.
// Node 22, zero npm dependencies. Start: node server.js --config /path/to/reference.json
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// ---------------------------------------------------------------------------
// CLI args
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const out = { config: null, env: path.join(os.homedir(), 'workspace', '.env') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const take = () => { const v = argv[++i]; if (!v) die(`Missing value for ${a}`); return v; };
    if (a === '--config' || a === '-c') out.config = take();
    else if (a.startsWith('--config=')) out.config = a.slice(9);
    else if (a === '--env' || a === '-e') out.env = take();
    else if (a.startsWith('--env=')) out.env = a.slice(6);
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node server.js --config /path/to/reference.json [--env ~/workspace/.env]\n' +
        'Env: PORT (default 3001), ES_URL, ES_API_KEY, EXA_API_KEY, LLM_BASE_URL, LLM_API_KEY, LLM_MODEL');
      process.exit(0);
    } else die(`Unknown argument: ${a} (try --help)`);
  }
  if (!out.config) die('Missing --config. Example: node server.js --config ../data/m3-secops/reference.json');
  out.config = path.resolve(expandHome(out.config));
  out.env = path.resolve(expandHome(out.env));
  return out;
}
function expandHome(p) { return p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p; }
function die(msg) { console.error(`[reference-app] ${msg}`); process.exit(1); }

const ARGS = parseArgs(process.argv.slice(2));
const PORT = Number(process.env.PORT) || 3001; // process env only: the shared .env may hold the learner app's PORT
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const TIMEOUTS = { es: 15000, exa: 20000, llm: 60000 };

// ---------------------------------------------------------------------------
// .env (re-read when it changes, so `set-exa-key` takes effect without a restart)
// ---------------------------------------------------------------------------
let envCache = { mtimeMs: -1, values: {} };
function parseDotenv(text) {
  const values = {};
  for (let line of text.split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice(7).trim();
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    } else {
      const hash = val.search(/\s#/);
      if (hash >= 0) val = val.slice(0, hash).trim();
    }
    values[key] = val;
  }
  return values;
}
function loadDotenv() {
  try {
    const st = fs.statSync(ARGS.env);
    if (st.mtimeMs !== envCache.mtimeMs) {
      envCache = { mtimeMs: st.mtimeMs, values: parseDotenv(fs.readFileSync(ARGS.env, 'utf8')) };
    }
  } catch {
    envCache = { mtimeMs: -1, values: {} };
  }
  return envCache.values;
}
// Process env wins when set; the .env file fills anything missing.
function env(name, fallback = '') {
  const fileVals = loadDotenv();
  const v = (process.env[name] && process.env[name].trim()) || (fileVals[name] && fileVals[name].trim());
  return v || fallback;
}
function settings() {
  return {
    esUrl: env('ES_URL').replace(/\/+$/, ''),
    esKey: env('ES_API_KEY'),
    exaKey: env('EXA_API_KEY'),
    exaBase: env('EXA_BASE_URL', 'https://api.exa.ai').replace(/\/+$/, ''),
    llmBase: env('LLM_BASE_URL').replace(/\/+$/, ''),
    llmKey: env('LLM_API_KEY'),
    llmModel: env('LLM_MODEL', 'gemini-3.1-flash'),
  };
}

// ---------------------------------------------------------------------------
// Mission config (re-read when the file changes)
// ---------------------------------------------------------------------------
let configCache = { mtimeMs: -1, value: null };
function normalizeConfig(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('config is not a JSON object');
  if (!Array.isArray(raw.indices) || raw.indices.length === 0) throw new Error('config.indices must be a non-empty array');
  const indices = raw.indices.map((ix, i) => {
    if (!ix || !ix.name) throw new Error(`config.indices[${i}] needs a "name"`);
    const text_fields = Array.isArray(ix.text_fields) ? ix.text_fields : [];
    return {
      name: ix.name,
      label: ix.label || ix.name,
      title_field: ix.title_field || null,
      text_fields,
      semantic_field: ix.semantic_field || null,
      display_fields: Array.isArray(ix.display_fields) && ix.display_fields.length
        ? ix.display_fields : (ix.title_field ? [ix.title_field] : []),
      filters: Array.isArray(ix.filters) ? ix.filters : [],
      date_field: ix.date_field || null,
    };
  });
  const exa = raw.exa && typeof raw.exa === 'object' ? raw.exa : {};
  return {
    mission: raw.mission || '',
    title: raw.title || 'Reference app',
    persona: raw.persona || '',
    banner: typeof raw.banner === 'string' ? raw.banner : null,
    money_question: raw.money_question || '',
    money_prompt: raw.money_prompt ||
      'You are an analyst. Answer using both the private evidence (from the organization\'s own data in Elastic) and the public evidence (live web results from Exa).',
    indices,
    exa: {
      default_query: exa.default_query || '',
      num_results: Math.min(Math.max(Number(exa.num_results) || 6, 1), 25),
      category: exa.category || null,
    },
    examples: Array.isArray(raw.examples) ? raw.examples.filter((e) => typeof e === 'string') : [],
  };
}
function getConfig() {
  const st = fs.statSync(ARGS.config);
  if (st.mtimeMs !== configCache.mtimeMs) {
    const value = normalizeConfig(JSON.parse(fs.readFileSync(ARGS.config, 'utf8')));
    configCache = { mtimeMs: st.mtimeMs, value };
  }
  return configCache.value;
}

// ---------------------------------------------------------------------------
// Errors + fetch with timeout
// ---------------------------------------------------------------------------
class AppError extends Error {
  constructor(status, message, { service, upstream_status, hint } = {}) {
    super(message);
    this.status = status;
    this.service = service;
    this.upstream_status = upstream_status;
    this.hint = hint;
  }
  toJSON() {
    return { error: this.message, service: this.service, upstream_status: this.upstream_status, hint: this.hint };
  }
}

async function fetchJson(service, url, opts, timeoutMs, hintFor) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, { ...opts, signal: ctrl.signal });
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError') {
      throw new AppError(504, `${service} did not answer within ${timeoutMs / 1000}s`, {
        service, hint: hintFor ? hintFor(0, 'timeout') : undefined,
      });
    }
    const code = (err.cause && (err.cause.code || err.cause.message)) || err.message;
    throw new AppError(502, `Could not reach ${service} (${code})`, {
      service, hint: hintFor ? hintFor(0, 'network') : undefined,
    });
  }
  let text;
  try { text = await res.text(); } finally { clearTimeout(timer); }
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!res.ok) {
    const msg = upstreamMessage(json, text);
    throw new AppError(res.status >= 500 ? 502 : res.status === 404 ? 404 : 502,
      `${service} returned ${res.status}: ${msg}`, {
        service, upstream_status: res.status, hint: hintFor ? hintFor(res.status, msg, json) : undefined,
      });
  }
  return json;
}

function upstreamMessage(json, text) {
  if (json) {
    const e = json.error;
    if (e && typeof e === 'object') {
      const rc = Array.isArray(e.root_cause) && e.root_cause[0];
      const reason = (rc && rc.reason) || e.reason || e.message;
      const type = (rc && rc.type) || e.type;
      if (reason) return type ? `${type}: ${reason}` : String(reason);
    }
    if (typeof e === 'string') return e;
    if (json.message) return String(json.message);
    if (json.detail) return typeof json.detail === 'string' ? json.detail : JSON.stringify(json.detail);
  }
  return (text || 'no response body').slice(0, 300);
}

// ---------------------------------------------------------------------------
// Elasticsearch
// ---------------------------------------------------------------------------
function esHint(index) {
  return (status, msg) => {
    const envPath = ARGS.env;
    if (status === 0 && msg === 'timeout') return 'Elasticsearch is slow or unreachable. Check ES_URL and try again.';
    if (status === 0) return `Check ES_URL in ${envPath}. It should look like https://<project>.es.<region>.elastic.cloud`;
    if (status === 401 || status === 403) return `Elasticsearch rejected the API key. Check ES_API_KEY in ${envPath}.`;
    if (status === 404 || /index_not_found/.test(msg)) {
      return `Index "${index}" does not exist yet. Check that the mission data finished loading (or fix the index name in reference.json).`;
    }
    if (/semantic|inference/i.test(msg)) return 'The semantic field may still be embedding, or is not a semantic_text field. Keyword search still works.';
    return undefined;
  };
}

async function esSearch(index, body) {
  const s = settings();
  if (!s.esUrl || !s.esKey) {
    throw new AppError(503, 'Elasticsearch is not configured', {
      service: 'Elasticsearch', hint: `Set ES_URL and ES_API_KEY in ${ARGS.env}`,
    });
  }
  return fetchJson('Elasticsearch', `${s.esUrl}/${encodeURIComponent(index)}/_search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `ApiKey ${s.esKey}` },
    body: JSON.stringify(body),
  }, TIMEOUTS.es, esHint(index));
}

// Date field: from config, else discovered once from the mapping.
const dateFieldCache = new Map();
const DATE_PREFERENCE = ['date', '@timestamp', 'timestamp', 'created_at', 'updated_at', 'published_at', 'opened_at', 'reported_at'];
// Among several date fields, prefer "activity" dates (last_contact_date, updated_date, opened_date)
// over future or static ones (renewal_date, close_date, customer_since).
function pickRecencyField(dates) {
  if (!dates.length) return null;
  const score = (n) => {
    let s = 0;
    if (/last|updated|modified/.test(n)) s += 3;
    if (/opened|created|reported|submitted|posted|published/.test(n)) s += 2;
    if (/date|time|_at$/.test(n)) s += 1;
    if (/renewal|close|due|expir|since|resolved|end|start|birth|deadline|next/.test(n)) s -= 5;
    return s;
  };
  return [...dates].sort((a, b) => score(b) - score(a))[0];
}

async function getDateField(ix) {
  if (ix.date_field) return ix.date_field;
  if (dateFieldCache.has(ix.name)) return dateFieldCache.get(ix.name);
  const s = settings();
  if (!s.esUrl || !s.esKey) return null;
  try {
    const json = await fetchJson('Elasticsearch', `${s.esUrl}/${encodeURIComponent(ix.name)}/_mapping`, {
      headers: { Authorization: `ApiKey ${s.esKey}` },
    }, TIMEOUTS.es);
    const dates = [];
    for (const v of Object.values(json || {})) {
      const props = (v && v.mappings && v.mappings.properties) || {};
      for (const [name, def] of Object.entries(props)) {
        if (def && def.type === 'date') dates.push(name);
        else if (def && def.properties) {
          for (const [sub, sdef] of Object.entries(def.properties)) if (sdef && sdef.type === 'date') dates.push(`${name}.${sub}`);
        }
      }
    }
    const pick = DATE_PREFERENCE.find((d) => dates.includes(d)) || pickRecencyField(dates);
    dateFieldCache.set(ix.name, pick);
    return pick;
  } catch {
    return null; // not cached: try again next time
  }
}

function getPath(obj, dotted) {
  if (!obj || !dotted) return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, dotted)) return obj[dotted];
  return dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function plain(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(plain).filter(Boolean).join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function truncate(str, n) {
  str = String(str || '').replace(/\s+/g, ' ').trim();
  if (str.length <= n) return str;
  const cut = str.slice(0, n);
  const sp = cut.lastIndexOf(' ');
  return (sp > n * 0.6 ? cut.slice(0, sp) : cut) + '…';
}

// Truncate text that contains <mark> tags, counting only visible characters.
function truncateMarked(str, n) {
  str = String(str || '').replace(/\s+/g, ' ').trim();
  let out = '', visible = 0, open = false, i = 0;
  while (i < str.length) {
    if (str.startsWith('<mark>', i)) { out += '<mark>'; open = true; i += 6; continue; }
    if (str.startsWith('</mark>', i)) { out += '</mark>'; open = false; i += 7; continue; }
    if (visible >= n) { out += '…'; break; }
    out += str[i]; visible++; i++;
  }
  if (open) out += '</mark>';
  return out;
}

function buildSearchBody(ix, q, size, filters, { mode, highlight, dateField }) {
  const filterClauses = Object.entries(filters).map(([f, v]) => ({ term: { [f]: v } }));
  const body = { size, _source: ix.semantic_field ? { excludes: [ix.semantic_field] } : true };

  if (!q) {
    body.query = filterClauses.length ? { bool: { filter: filterClauses } } : { match_all: {} };
    if (dateField) body.sort = [{ [dateField]: { order: 'desc', unmapped_type: 'date' } }];
    return body;
  }

  const fields = [];
  if (ix.title_field) fields.push(`${ix.title_field}^2`);
  for (const f of ix.text_fields) if (f !== ix.title_field) fields.push(f);
  const lexical = fields.length
    ? { multi_match: { query: q, fields, type: 'best_fields', lenient: true } }
    : { query_string: { query: q, lenient: true } };

  if (mode === 'hybrid') {
    const std = (query) => (filterClauses.length ? { standard: { query, filter: filterClauses } } : { standard: { query } });
    body.retriever = {
      rrf: {
        retrievers: [std(lexical), std({ semantic: { field: ix.semantic_field, query: q } })],
        rank_window_size: Math.max(50, size),
      },
    };
  } else {
    body.query = filterClauses.length ? { bool: { must: lexical, filter: filterClauses } } : lexical;
  }

  if (highlight && ix.text_fields.length) {
    body.highlight = {
      pre_tags: ['<mark>'], post_tags: ['</mark>'],
      fields: Object.fromEntries(ix.text_fields.map((f) => [f, { fragment_size: 160, number_of_fragments: 2 }])),
    };
  }
  return body;
}

function shapeHit(ix, h, dateField) {
  const src = h._source || {};
  const display = {};
  for (const f of ix.display_fields) {
    const v = getPath(src, f);
    if (v !== undefined && v !== null && v !== '') display[f] = plain(v);
  }
  let snippet = '';
  let snippet_marked = false;
  if (h.highlight) {
    const frags = ix.text_fields.flatMap((f) => h.highlight[f] || []);
    if (frags.length) { snippet = truncateMarked(frags.join(' … '), 300); snippet_marked = true; }
  }
  if (!snippet) {
    for (const f of ix.text_fields) {
      const v = plain(getPath(src, f));
      if (v) { snippet = truncate(v, 300); break; }
    }
  }
  const title = plain(getPath(src, ix.title_field)) || plain(src.name) || plain(src.title) || h._id;
  return {
    _id: h._id,
    _index: h._index,
    _score: h._score,
    index: ix.name,
    index_label: ix.label,
    doc_id: src.id != null ? String(src.id) : h._id,
    title,
    date: dateField ? plain(getPath(src, dateField)) || null : null,
    display_fields: display,
    snippet,
    snippet_marked,
    // Fuller text for the LLM prompt (not sent to the browser).
    _llm_text: ix.text_fields.map((f) => plain(getPath(src, f))).filter(Boolean).join(' | ').slice(0, 900),
  };
}

// Hybrid first; on a 400 retry without highlight, then fall back to keyword-only.
async function searchIndex(ix, q, size, filters = {}) {
  const dateField = await getDateField(ix);
  const attempts = [];
  if (q && ix.semantic_field) {
    attempts.push({ mode: 'hybrid', highlight: true }, { mode: 'hybrid', highlight: false });
  }
  attempts.push({ mode: q ? 'keyword' : 'newest', highlight: true });

  let lastErr = null;
  const notes = [];
  for (const a of attempts) {
    const body = buildSearchBody(ix, q, size, filters, { ...a, dateField });
    try {
      const t0 = Date.now();
      const json = await esSearch(ix.name, body);
      const hits = ((json && json.hits && json.hits.hits) || []).map((h) => shapeHit(ix, h, dateField));
      const total = json && json.hits && json.hits.total;
      return {
        index: ix.name,
        label: ix.label,
        mode: a.mode === 'hybrid' ? 'hybrid (rrf: BM25 + semantic)' : a.mode === 'keyword' ? 'keyword (BM25)' : (dateField ? `newest by ${dateField}` : 'all documents'),
        total: typeof total === 'object' ? total.value : (total ?? hits.length),
        took_ms: Date.now() - t0,
        note: notes.length ? notes.join(' ') : undefined,
        hits,
      };
    } catch (err) {
      lastErr = err;
      // Only fall through on a request-shape problem (400); auth / missing index / timeouts are final.
      if (!(err instanceof AppError) || err.upstream_status !== 400) throw err;
      if (a.mode === 'hybrid' && !a.highlight) notes.push(`Semantic search failed (${err.message}); showing keyword results.`);
    }
  }
  throw lastErr;
}

// ---------------------------------------------------------------------------
// Exa
// ---------------------------------------------------------------------------
const EXA_DISABLED = { disabled: true, message: 'Run set-exa-key <key> in the Terminal to enable live web results' };

function exaHint(status, msg) {
  if (status === 0 && msg === 'timeout') return 'Exa took too long. Try again or shorten the query.';
  if (status === 0) return 'Could not reach Exa. Check the VM has outbound internet access.';
  if (status === 401 || status === 403) return 'Exa rejected the key. Run set-exa-key <key> in the Terminal with a valid key.';
  if (status === 402 || status === 429) return 'Exa rate limit or credits exhausted. Wait a moment and try again.';
  return undefined;
}

async function exaSearch(q, numResults) {
  const s = settings();
  const cfg = getConfig();
  if (!s.exaKey) return { ...EXA_DISABLED, results: [] };
  const body = {
    query: q,
    numResults: numResults || cfg.exa.num_results,
    type: 'auto',
    contents: { highlights: true, text: { maxCharacters: 800 } },
  };
  if (cfg.exa.category) body.category = cfg.exa.category;
  const t0 = Date.now();
  const json = await fetchJson('Exa', `${s.exaBase}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': s.exaKey },
    body: JSON.stringify(body),
  }, TIMEOUTS.exa, exaHint);
  const results = ((json && json.results) || []).map((r) => {
    let domain = '';
    try { domain = new URL(r.url).hostname.replace(/^www\./, ''); } catch { /* bad url */ }
    const highlights = Array.isArray(r.highlights) ? r.highlights.filter(Boolean) : [];
    return {
      title: r.title || r.url,
      url: r.url,
      domain,
      publishedDate: r.publishedDate || null,
      author: r.author || null,
      highlights,
      snippet: truncate(highlights.length ? highlights.join(' … ') : (r.text || r.summary || ''), 400),
      _llm_text: truncate((highlights.join(' … ') + ' ' + (r.text || '')).trim(), 900),
    };
  });
  return { disabled: false, query: q, took_ms: Date.now() - t0, results };
}

// ---------------------------------------------------------------------------
// LLM (OpenAI-compatible chat completions)
// ---------------------------------------------------------------------------
function llmHint(status, msg) {
  if (status === 0 && msg === 'timeout') return 'The LLM took longer than 60s. Try again; the evidence below is still live.';
  if (status === 0) return `Could not reach LLM_BASE_URL. Check it in ${ARGS.env}.`;
  if (status === 401 || status === 403) return `The LLM gateway rejected LLM_API_KEY. Check ${ARGS.env} (gateway keys expire after 24h).`;
  if (status === 404 || /model/i.test(msg)) return 'The gateway may not serve LLM_MODEL. Check the model name in .env.';
  if (status === 429 || /budget/i.test(msg)) return 'Rate limit or budget reached on the LLM gateway key. Run `budget` in the Terminal.';
  return undefined;
}

async function llmChat(system, user) {
  const s = settings();
  const base = /\/v1$/.test(s.llmBase) ? s.llmBase : `${s.llmBase}/v1`;
  const json = await fetchJson('LLM', `${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.llmKey}` },
    body: JSON.stringify({
      model: s.llmModel,
      temperature: 0.2,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  }, TIMEOUTS.llm, llmHint);
  const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
  if (!content) throw new AppError(502, 'LLM returned no answer text', { service: 'LLM', hint: 'Try again or switch LLM_MODEL.' });
  return { text: Array.isArray(content) ? content.map((c) => c.text || '').join('') : String(content), model: json.model || s.llmModel };
}

function buildUserMessage(question, priv, web, webDisabled) {
  const lines = [`Question: ${question}`, '', 'PRIVATE evidence from Elastic (only this organization knows this):'];
  if (!priv.length) lines.push('(none found)');
  for (const p of priv) {
    const fields = Object.entries(p.display_fields).map(([k, v]) => `${k}: ${v}`).join('; ');
    lines.push(`[${p.label}] (index: ${p.index}, id: ${p.doc_id}) ${p.title}${fields ? ` | ${fields}` : ''}${p.date ? ` | date: ${p.date}` : ''}`);
    if (p._llm_text) lines.push(`    ${p._llm_text}`);
  }
  lines.push('', 'PUBLIC evidence from the live web via Exa (what the world says right now):');
  if (webDisabled) lines.push('(live web search is not enabled; say that public context is missing)');
  else if (!web.length) lines.push('(none found)');
  for (const w of web) {
    lines.push(`[${w.label}] ${w.title} (${w.domain}${w.publishedDate ? `, ${w.publishedDate.slice(0, 10)}` : ''}) ${w.url}`);
    if (w._llm_text) lines.push(`    ${w._llm_text}`);
  }
  lines.push('',
    'Answer in markdown. Follow the format in your instructions; if they give none, use 3 to 7 concise bullets. Join the two sides: what the private data shows, what the public web says right now, and what that means together.',
    'Cite every claim with the evidence labels exactly as given, like [P1] or [W2] (you may cite URLs too, but always include the label). Use only the evidence above; if it does not support part of the answer, say what is missing. No preamble.');
  return lines.join('\n');
}

const stripPrivate = (o) => { const { _llm_text, ...rest } = o; return rest; };

async function answer(question) {
  const cfg = getConfig();
  const s = settings();
  const timings = {};
  const errors = [];

  const t0 = Date.now();
  const privTasks = cfg.indices.map((ix) => {
    const t = Date.now();
    return searchIndex(ix, question, 4).then((r) => { timings[`es:${ix.name}`] = Date.now() - t; return r; });
  });
  const tWeb = Date.now();
  const webTask = exaSearch(question).then((r) => { timings.exa = Date.now() - tWeb; return r; });
  const [webSettled, ...privSettled] = await Promise.allSettled([webTask, ...privTasks]);
  timings.elastic = Math.max(0, ...cfg.indices.map((ix) => timings[`es:${ix.name}`] || 0));

  const priv = [];
  privSettled.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      for (const h of r.value.hits) priv.push({ ...h, mode: r.value.mode });
    } else {
      errors.push({ source: cfg.indices[i].label, index: cfg.indices[i].name, ...errorJson(r.reason) });
    }
  });
  priv.forEach((p, i) => { p.label = `P${i + 1}`; });

  let web = [];
  let webDisabled = false;
  let webMessage;
  if (webSettled.status === 'fulfilled') {
    webDisabled = !!webSettled.value.disabled;
    webMessage = webSettled.value.message;
    web = webSettled.value.results.map((w, i) => ({ ...w, label: `W${i + 1}` }));
  } else {
    errors.push({ source: 'Exa', ...errorJson(webSettled.reason) });
  }
  timings.retrieval = Date.now() - t0;

  const out = {
    question, answer: null, model: null, message: null,
    private: priv.map(stripPrivate), web: web.map(stripPrivate),
    web_disabled: webDisabled, web_message: webMessage, errors, timings,
  };

  if (!s.llmBase || !s.llmKey) {
    out.message = `No LLM configured, so here is the raw evidence. Set LLM_BASE_URL and LLM_API_KEY in ${ARGS.env} to get a written answer.`;
    return out;
  }
  if (!priv.length && !web.length) {
    out.message = 'No evidence came back from Elastic or Exa, so there is nothing to answer from. Fix the errors below and try again.';
    return out;
  }
  const tl = Date.now();
  try {
    const r = await llmChat(cfg.money_prompt, buildUserMessage(question, priv, web, webDisabled));
    out.answer = r.text.trim();
    out.model = r.model;
  } catch (err) {
    out.message = 'The LLM call failed, so here is the raw evidence.';
    errors.push({ source: 'LLM', ...errorJson(err) });
  }
  timings.llm = Date.now() - tl;
  return out;
}

function errorJson(err) {
  if (err instanceof AppError) return err.toJSON();
  return { error: (err && err.message) || String(err) };
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
};

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new AppError(413, 'Request body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function findIndex(name) {
  const ix = getConfig().indices.find((i) => i.name === name);
  if (!ix) {
    throw new AppError(400, `Unknown index "${name}"`, {
      hint: `Use one of: ${getConfig().indices.map((i) => i.name).join(', ')}`,
    });
  }
  return ix;
}

async function handleApi(req, res, url) {
  const p = url.pathname;
  const qs = url.searchParams;

  if (p === '/api/health') return send(res, 200, { ok: true });

  if (p === '/api/config' && req.method === 'GET') {
    const cfg = getConfig();
    const s = settings();
    return send(res, 200, {
      mission: cfg.mission, title: cfg.title, persona: cfg.persona, banner: cfg.banner,
      money_question: cfg.money_question, examples: cfg.examples,
      indices: cfg.indices.map((ix) => ({
        name: ix.name, label: ix.label, title_field: ix.title_field, display_fields: ix.display_fields, text_fields: ix.text_fields,
        filters: ix.filters, semantic: !!ix.semantic_field, date_field: ix.date_field,
      })),
      exa: { default_query: cfg.exa.default_query, num_results: cfg.exa.num_results, category: cfg.exa.category },
      flags: { exa: !!s.exaKey, llm: !!(s.llmBase && s.llmKey), elastic: !!(s.esUrl && s.esKey) },
      llm_model: s.llmBase && s.llmKey ? s.llmModel : null,
    });
  }

  if (p === '/api/search' && req.method === 'GET') {
    const ix = findIndex(qs.get('index') || '');
    const q = (qs.get('q') || '').trim();
    const size = Math.min(Math.max(parseInt(qs.get('size'), 10) || 10, 1), 50);
    const filters = {};
    for (const [k, v] of qs) {
      if (k.startsWith('filter.') && v !== '') {
        const f = k.slice(7);
        if (ix.filters.includes(f)) filters[f] = v;
      }
    }
    const r = await searchIndex(ix, q, size, filters);
    return send(res, 200, { ...r, q, hits: r.hits.map(stripPrivate) });
  }

  if (p === '/api/facets' && req.method === 'GET') {
    const ix = findIndex(qs.get('index') || '');
    if (!ix.filters.length) return send(res, 200, { index: ix.name, facets: {} });
    const body = {
      size: 0,
      aggs: Object.fromEntries(ix.filters.map((f) => [f, { terms: { field: f, size: 25 } }])),
    };
    try {
      const json = await esSearch(ix.name, body);
      const facets = {};
      for (const f of ix.filters) {
        const b = json && json.aggregations && json.aggregations[f];
        facets[f] = b ? b.buckets.map((x) => ({ value: x.key_as_string || String(x.key), count: x.doc_count })) : [];
      }
      return send(res, 200, { index: ix.name, facets });
    } catch (err) {
      if (err instanceof AppError && err.upstream_status === 400) {
        return send(res, 200, { index: ix.name, facets: {}, note: `Filters unavailable: ${err.message}` });
      }
      throw err;
    }
  }

  if (p === '/api/web' && req.method === 'GET') {
    const q = (qs.get('q') || '').trim() || getConfig().exa.default_query;
    if (!q) throw new AppError(400, 'Missing q', { hint: 'Add ?q=<what to search the web for>' });
    const n = parseInt(qs.get('num'), 10) || undefined;
    const r = await exaSearch(q, n ? Math.min(Math.max(n, 1), 25) : undefined);
    return send(res, 200, r.disabled ? { disabled: true, message: r.message } : { ...r, results: r.results.map(stripPrivate) });
  }

  if (p === '/api/answer' && req.method === 'POST') {
    let payload = {};
    const raw = await readBody(req);
    try { payload = raw ? JSON.parse(raw) : {}; } catch { throw new AppError(400, 'Body must be JSON like {"question":"..."}'); }
    const question = String(payload.question || '').trim() || getConfig().money_question;
    if (!question) throw new AppError(400, 'Missing question');
    if (question.length > 2000) throw new AppError(400, 'Question is too long (max 2000 characters)');
    return send(res, 200, await answer(question));
  }

  throw new AppError(404, `No API route ${req.method} ${p}`);
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA fallback for unknown non-asset paths
      if (!path.extname(rel)) return serveStatic(req, res, new URL('/', url));
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  const url = new URL(req.url, 'http://localhost');
  res.on('finish', () => {
    if (url.pathname.startsWith('/api/')) {
      console.log(`[reference-app] ${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - t0}ms`);
    }
  });
  try {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
    else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, url);
    else { res.writeHead(405); res.end(); }
  } catch (err) {
    if (err instanceof AppError) return send(res, err.status || 500, err.toJSON());
    if (err && err.code === 'ENOENT' && String(err.path) === ARGS.config) {
      return send(res, 500, { error: `Config file not found: ${ARGS.config}` });
    }
    if (err instanceof SyntaxError) return send(res, 500, { error: `Config is not valid JSON: ${err.message}`, hint: `Fix ${ARGS.config}` });
    console.error('[reference-app] unexpected error:', err && err.stack ? err.stack : err);
    send(res, 500, { error: (err && err.message) || 'Internal error' });
  }
});

// Validate config at startup so a typo fails loudly.
try { getConfig(); } catch (err) { die(`Could not load config ${ARGS.config}: ${err.message}`); }

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') die(`Port ${PORT} is already in use. Stop the other process or start with PORT=<other port>.`);
  die(err.message);
});

server.listen(PORT, HOST, () => {
  const cfg = getConfig();
  const s = settings();
  console.log(`[reference-app] "${cfg.title}" (${cfg.mission || 'mission'}) on http://${HOST}:${PORT}`);
  console.log(`[reference-app] config: ${ARGS.config}`);
  console.log(`[reference-app] env file: ${ARGS.env}${fs.existsSync(ARGS.env) ? '' : ' (not found; using process env only)'}`);
  console.log(`[reference-app] indices: ${cfg.indices.map((i) => i.name).join(', ')}`);
  console.log(`[reference-app] elastic: ${s.esUrl && s.esKey ? 'configured' : 'MISSING ES_URL/ES_API_KEY'} | exa: ${s.exaKey ? 'on' : 'off (set-exa-key)'} | llm: ${s.llmBase && s.llmKey ? s.llmModel : 'off'}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); process.exit(0); });
