#!/usr/bin/env node
// End-to-end smoke test: mocks + server.js + every endpoint. No network, no real keys.
// Run: node test/smoke.js
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startMocks } = require('./mock-servers');

const ROOT = path.join(__dirname, '..');
const CONFIG = path.join(__dirname, 'test-reference.json');
const PORT = 3000 + 1000 + Math.floor(Math.random() * 900); // 4000-4899

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra !== undefined ? `  -> ${typeof extra === 'string' ? extra : JSON.stringify(extra).slice(0, 400)}` : ''}`); }
}

function writeEnv(file, vars) {
  fs.writeFileSync(file, Object.entries(vars).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  const t = new Date(Date.now() + Math.floor(Math.random() * 100000)); // force a new mtime
  fs.utimesSync(file, t, t);
}

async function get(p) {
  const res = await fetch(`http://127.0.0.1:${PORT}${p}`);
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text };
}
async function post(p, body) {
  const res = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: JSON.parse(text), text };
}

async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try { const r = await get('/api/health'); if (r.status === 200) return; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
}

(async () => {
  const mocks = await startMocks();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'refapp-'));
  const envFile = path.join(tmp, '.env');
  const fullEnv = {
    ES_URL: mocks.urls.es, ES_API_KEY: mocks.keys.es,
    EXA_API_KEY: mocks.keys.exa, EXA_BASE_URL: mocks.urls.exa,
    LLM_BASE_URL: mocks.urls.llm, LLM_API_KEY: mocks.keys.llm, LLM_MODEL: 'gemini-3.1-flash',
  };
  writeEnv(envFile, fullEnv);

  let serverOut = '';
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js'), '--config', CONFIG, '--env', envFile], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => { serverOut += d; });
  child.stderr.on('data', (d) => { serverOut += d; });
  const allBodies = [];
  const track = (r) => { allBodies.push(r.text); return r; };

  try {
    await waitUp();
    console.log(`server.js up on :${PORT} (mock ES ${mocks.urls.es}, Exa ${mocks.urls.exa}, LLM ${mocks.urls.llm})\n`);

    console.log('Static');
    let r = await get('/');
    check('GET / serves index.html', r.status === 200 && r.text.includes('<script src="/app.js">'));
    r = await get('/app.js'); check('GET /app.js', r.status === 200 && r.text.includes('renderAnswer'));
    r = await get('/style.css'); check('GET /style.css', r.status === 200);
    r = await get('/../server.js'); check('path traversal blocked', !r.text.includes('require(\'node:http\')'));

    console.log('\n/api/config');
    r = track(await get('/api/config'));
    check('200', r.status === 200);
    check('title + persona + money_question', r.json.title === 'Are We Exposed?' && !!r.json.persona && !!r.json.money_question);
    check('banner', r.json.banner && r.json.banner.startsWith('Test config'));
    check('indices listed', r.json.indices.length === 2 && r.json.indices[0].name === 'secops-assets');
    check('flags exa+llm true', r.json.flags.exa === true && r.json.flags.llm === true, r.json.flags);
    check('examples', r.json.examples.length === 3);

    console.log('\n/api/search (hybrid)');
    mocks.logs.es.length = 0;
    r = track(await get('/api/search?index=secops-assets&q=openssl&size=10'));
    check('200', r.status === 200, r.json);
    let sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    console.log(`    ES request body: ${JSON.stringify(sent.body)}`);
    check('ES auth header is ApiKey', sent.auth === `ApiKey ${mocks.keys.es}`);
    const rrf = sent.body.retriever && sent.body.retriever.rrf;
    check('rrf retriever used', !!rrf);
    check('rank_window_size >= size', rrf && rrf.rank_window_size >= sent.body.size, { rws: rrf && rrf.rank_window_size, size: sent.body.size });
    check('rank_window_size is 50', rrf && rrf.rank_window_size === 50);
    check('multi_match on title + text fields', JSON.stringify(rrf.retrievers[0]).includes('"multi_match"') && rrf.retrievers[0].standard.query.multi_match.fields.join() === 'hostname^2,notes');
    check('semantic query on notes_semantic', rrf.retrievers[1].standard.query.semantic.field === 'notes_semantic');
    check('hits shaped', r.json.hits.length === 3 && r.json.hits[0]._id === 'es-a-001' && r.json.hits[0].display_fields.version === '3.0.8');
    check('highlight snippet with <mark>', r.json.hits[0].snippet.includes('<mark>openssl</mark>') && r.json.hits[0].snippet_marked === true);
    check('snippet <= ~300 visible chars', r.json.hits.every((h) => h.snippet.replace(/<\/?mark>/g, '').length <= 301));
    check('no _llm_text leaked to browser', !r.text.includes('_llm_text'));
    check('mode label hybrid', /hybrid/.test(r.json.mode));

    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-assets&q=openssl&size=50');
    sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    check('size=50 -> rank_window_size 50 (>= size)', sent.body.retriever.rrf.rank_window_size >= 50 && sent.body.size === 50);
    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-assets&q=openssl&size=500');
    sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    check('size capped at 50', sent.body.size === 50 && sent.body.retriever.rrf.rank_window_size >= sent.body.size);

    console.log('\n/api/search (filters, empty q, no semantic, fallback, errors)');
    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-assets&q=openssl&filter.environment=prod&filter.bogus=x');
    sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    check('filter applied to both retrievers, unknown filter ignored',
      JSON.stringify(sent.body.retriever.rrf.retrievers[0].standard.filter) === '[{"term":{"environment":"prod"}}]' &&
      JSON.stringify(sent.body.retriever.rrf.retrievers[1].standard.filter) === '[{"term":{"environment":"prod"}}]' &&
      !JSON.stringify(sent.body).includes('bogus'));

    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-assets&q=');
    sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    check('empty q -> match_all sorted by date_field desc', !!sent.body.query.match_all && sent.body.sort[0].last_seen.order === 'desc', sent.body);
    check('empty q mode label', /newest by last_seen/.test(r.json.mode));

    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-incidents&q=');
    sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    check('no date_field in config -> discovered from mapping', sent && sent.body.sort && sent.body.sort[0].opened, sent && sent.body);

    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-incidents&q=tls');
    sent = mocks.logs.es.find((e) => e.url.endsWith('/_search'));
    check('no semantic_field -> plain multi_match', !sent.body.retriever && !!sent.body.query.multi_match, sent.body);
    check('keyword mode label', /keyword/.test(r.json.mode));

    mocks.logs.es.length = 0;
    r = await get('/api/search?index=secops-assets&q=FORCE_SEMANTIC_FAIL');
    check('semantic 400 -> falls back to keyword with a note', r.status === 200 && /keyword/.test(r.json.mode) && /Semantic search failed/.test(r.json.note || ''), r.json);
    check('fallback tried hybrid twice then keyword', mocks.logs.es.filter((e) => e.url.endsWith('/_search')).length === 3);

    r = await get('/api/search?index=nope&q=x');
    check('unknown index -> 400 with hint', r.status === 400 && /secops-assets/.test(r.json.hint || ''), r.json);

    console.log('\n/api/facets');
    r = await get('/api/facets?index=secops-assets');
    check('facets for filters', r.status === 200 && r.json.facets.environment.some((b) => b.value === 'prod'), r.json);

    console.log('\n/api/web (Exa via EXA_BASE_URL mock)');
    r = track(await get('/api/web?q=openssl%20advisory'));
    check('200', r.status === 200, r.json);
    const exaReq = mocks.logs.exa[mocks.logs.exa.length - 1];
    console.log(`    Exa request body: ${JSON.stringify(exaReq.body)}`);
    check('x-api-key header', exaReq.key === mocks.keys.exa);
    check('body shape', exaReq.body.query === 'openssl advisory' && exaReq.body.numResults === 6 && exaReq.body.type === 'auto' &&
      exaReq.body.contents.highlights === true && exaReq.body.contents.text.maxCharacters === 800 && exaReq.body.category === 'news');
    check('results shaped', r.json.results.length === 3 && r.json.results[0].domain === 'example0.com' && !!r.json.results[0].publishedDate && r.json.results[0].highlights.length === 1);

    console.log('\nPOST /api/answer (all services)');
    mocks.logs.llm.length = 0;
    r = track(await post('/api/answer', { question: 'Are we exposed to the new OpenSSL advisory?' }));
    check('200', r.status === 200, r.json);
    check('answer text', typeof r.json.answer === 'string' && r.json.answer.includes('[P1]'));
    check('private labelled P1..', r.json.private.length === 5 && r.json.private[0].label === 'P1' && r.json.private[4].label === 'P5', r.json.private.map((p) => p.label));
    check('top 4 per index (3 assets + 2 incidents in mock)', r.json.private.filter((p) => p.index === 'secops-assets').length === 3);
    check('web labelled W1..', r.json.web.length === 3 && r.json.web[0].label === 'W1');
    const llmReq = mocks.logs.llm[0];
    check('LLM POST /v1/chat/completions with Bearer', llmReq && llmReq.url === '/v1/chat/completions' && llmReq.auth === `Bearer ${mocks.keys.llm}`);
    check('LLM model from env', llmReq.body.model === 'gemini-3.1-flash');
    check('system prompt = money_prompt', llmReq.body.messages[0].role === 'system' && llmReq.body.messages[0].content.includes('Northwind'));
    const um = llmReq.body.messages[1].content;
    check('user msg has [P1] with index + id and [W1] with url', /\[P1\] \(index: secops-assets, id: a-001\)/.test(um) && /\[W1\] .*https:\/\/www\.example0\.com/.test(um));
    check('user msg asks for bullets with citations', /bullets/.test(um) && /\[P1\] or \[W2\]/.test(um));
    check('timings present', r.json.timings && r.json.timings.llm >= 0 && r.json.timings.retrieval >= 0);

    console.log('\nLLM_BASE_URL already ending in /v1');
    writeEnv(envFile, { ...fullEnv, LLM_BASE_URL: `${mocks.urls.llm}/v1` });
    mocks.logs.llm.length = 0;
    r = await post('/api/answer', { question: 'q' });
    check('no double /v1', mocks.logs.llm[0] && mocks.logs.llm[0].url === '/v1/chat/completions' && !!r.json.answer);

    console.log('\nExa disabled (no EXA_API_KEY; .env re-read without restart)');
    const { EXA_API_KEY, ...noExa } = fullEnv;
    writeEnv(envFile, noExa);
    r = track(await get('/api/web?q=anything'));
    check('/api/web -> disabled message', r.status === 200 && r.json.disabled === true && /set-exa-key <key>/.test(r.json.message), r.json);
    r = await get('/api/config');
    check('flags.exa false', r.json.flags.exa === false);
    r = track(await post('/api/answer', { question: 'Are we exposed?' }));
    check('answer still works with private only', r.status === 200 && r.json.web_disabled === true && r.json.web.length === 0 && !!r.json.answer, r.json);

    console.log('\nLLM missing');
    const { LLM_API_KEY, LLM_BASE_URL, ...noLlm } = fullEnv;
    writeEnv(envFile, noLlm);
    r = track(await post('/api/answer', { question: 'Are we exposed?' }));
    check('answer=null + message + evidence', r.status === 200 && r.json.answer === null && /LLM_BASE_URL/.test(r.json.message) && r.json.private.length > 0 && r.json.web.length > 0, r.json);
    r = await get('/api/config');
    check('flags.llm false', r.json.flags.llm === false);

    console.log('\nUpstream errors');
    writeEnv(envFile, { ...fullEnv, ES_API_KEY: 'wrong-key', EXA_API_KEY: 'wrong-exa', LLM_API_KEY: 'wrong-llm' });
    r = track(await get('/api/search?index=secops-assets&q=x'));
    check('bad ES key -> 502 + upstream_status 401 + hint', r.status === 502 && r.json.upstream_status === 401 && /ES_API_KEY/.test(r.json.hint), r.json);
    r = track(await get('/api/web?q=x'));
    check('bad Exa key -> upstream 401 + set-exa-key hint', r.json.upstream_status === 401 && /set-exa-key/.test(r.json.hint), r.json);
    r = track(await post('/api/answer', { question: 'x' }));
    check('answer with all upstreams failing -> errors[] per source, no answer', r.status === 200 && r.json.answer === null && r.json.errors.length === 3, r.json.errors);

    writeEnv(envFile, { ...fullEnv, LLM_API_KEY: 'wrong-llm' });
    r = track(await post('/api/answer', { question: 'x' }));
    check('LLM 401 -> evidence returned + LLM error with hint', r.json.answer === null && r.json.errors.some((e) => e.source === 'LLM' && e.upstream_status === 401 && /LLM_API_KEY/.test(e.hint)), r.json.errors);

    writeEnv(envFile, { ...fullEnv, ES_URL: 'http://127.0.0.1:1' });
    r = track(await get('/api/search?index=secops-assets&q=x'));
    check('ES unreachable -> 502 + ES_URL hint', r.status === 502 && /ES_URL/.test(r.json.hint || ''), r.json);

    r = await post('/api/answer', 'not json');
    check('bad body handled', r.status === 200 || r.status === 400);

    console.log('\nSecrets');
    const secrets = [mocks.keys.es, mocks.keys.exa, mocks.keys.llm, 'wrong-key', 'wrong-exa', 'wrong-llm'];
    check('no key in any API response', !allBodies.some((b) => secrets.some((s) => b.includes(s))));
    check('no key in server logs', !secrets.some((s) => serverOut.includes(s)));
  } catch (err) {
    fail++;
    console.error('Test crashed:', err);
  } finally {
    child.kill('SIGTERM');
    await mocks.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('\n--- server output ---\n' + serverOut); }
  process.exit(fail ? 1 : 0);
})();
