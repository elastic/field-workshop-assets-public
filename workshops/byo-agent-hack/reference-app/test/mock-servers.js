#!/usr/bin/env node
// Fake Elasticsearch, Exa and OpenAI-compatible LLM for testing the reference app offline.
// Run standalone:  node test/mock-servers.js   (ES :19200, Exa :19300, LLM :19400)
// Or require() it: const { startMocks } = require('./mock-servers');
'use strict';

const http = require('node:http');

const ES_KEY = 'test-es-key';
const EXA_KEY = 'test-exa-key';
const LLM_KEY = 'test-llm-key';

function readJson(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => { s += c; });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { resolve({ _raw: s }); } });
  });
}
function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

const DOCS = {
  'secops-assets': [
    { id: 'a-001', hostname: 'build-runner-07', software: 'openssl', version: '3.0.8', environment: 'prod', owner_team: 'platform',
      notes: 'CI runner pinned to <b>openssl</b> 3.0.8 because the HSM plugin breaks on 3.0.13. Ticket open to unpin.', last_seen: '2026-10-30T10:00:00Z' },
    { id: 'a-002', hostname: 'edge-gw-02', software: 'nginx', version: '1.24.0', environment: 'prod', owner_team: 'network',
      notes: 'Edge gateway. Patched last quarter. Owner says next window is mid November.', last_seen: '2026-10-29T08:12:00Z' },
    { id: 'a-003', hostname: 'lab-pi-11', software: 'openssl', version: '3.0.2', environment: 'lab', owner_team: 'robotics',
      notes: 'Robot arm controller test bench, air gapped (mostly).', last_seen: '2026-09-02T17:40:00Z' },
  ],
  'secops-incidents': [
    { id: 'i-101', title: 'TLS handshake failures on build runners', severity: 'high', opened: '2026-10-21T09:00:00Z',
      summary: 'Intermittent handshake errors after a partial openssl upgrade on two runners. Rolled back.' },
    { id: 'i-102', title: 'Expired cert on edge gateway', severity: 'medium', opened: '2026-08-11T13:30:00Z',
      summary: 'Cert expired on edge-gw-02. Renewed manually.' },
  ],
};

function esHandler(log) {
  return async (req, res) => {
    const body = req.method === 'POST' ? await readJson(req) : null;
    log.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
    if (req.headers.authorization !== `ApiKey ${ES_KEY}`) {
      return json(res, 401, { error: { root_cause: [{ type: 'security_exception', reason: 'unable to authenticate with provided credentials' }], type: 'security_exception', reason: 'unable to authenticate' }, status: 401 });
    }
    const m = req.url.match(/^\/([^/?]+)\/(_search|_mapping)/);
    if (!m) return json(res, 404, { error: 'no handler' });
    const index = decodeURIComponent(m[1]);
    if (!DOCS[index]) {
      return json(res, 404, { error: { root_cause: [{ type: 'index_not_found_exception', reason: `no such index [${index}]` }], type: 'index_not_found_exception', reason: `no such index [${index}]` }, status: 404 });
    }
    if (m[2] === '_mapping') {
      const props = index === 'secops-assets'
        ? { hostname: { type: 'keyword' }, notes: { type: 'text', copy_to: 'notes_semantic' }, notes_semantic: { type: 'semantic_text' }, last_seen: { type: 'date' } }
        : { title: { type: 'text' }, summary: { type: 'text' }, opened: { type: 'date' } };
      return json(res, 200, { [index]: { mappings: { properties: props } } });
    }
    // Simulate a semantic failure for a magic query, to exercise the keyword fallback.
    const s = JSON.stringify(body);
    if (s.includes('FORCE_SEMANTIC_FAIL') && body.retriever) {
      return json(res, 400, { error: { root_cause: [{ type: 'illegal_argument_exception', reason: 'Field [notes_semantic] is not a semantic_text field' }], type: 'illegal_argument_exception', reason: 'bad semantic' }, status: 400 });
    }
    if (body.aggs) {
      const aggregations = {};
      for (const [name, def] of Object.entries(body.aggs)) {
        const counts = {};
        for (const d of DOCS[index]) { const v = d[def.terms.field]; if (v != null) counts[v] = (counts[v] || 0) + 1; }
        aggregations[name] = { buckets: Object.entries(counts).map(([key, doc_count]) => ({ key, doc_count })) };
      }
      return json(res, 200, { hits: { total: { value: DOCS[index].length }, hits: [] }, aggregations });
    }
    const hits = DOCS[index].slice(0, body.size || 10).map((d, i) => {
      const hl = {};
      if (body.highlight) {
        for (const f of Object.keys(body.highlight.fields)) {
          if (d[f]) hl[f] = [String(d[f]).replace(/openssl/i, '<mark>openssl</mark>')];
        }
      }
      return { _index: index, _id: `es-${d.id}`, _score: 1 / (i + 61), _source: d, ...(body.highlight ? { highlight: hl } : {}) };
    });
    return json(res, 200, { took: 3, hits: { total: { value: DOCS[index].length, relation: 'eq' }, hits } });
  };
}

function exaHandler(log) {
  return async (req, res) => {
    const body = await readJson(req);
    log.push({ method: req.method, url: req.url, key: req.headers['x-api-key'], body });
    if (req.headers['x-api-key'] !== EXA_KEY) return json(res, 401, { error: 'Invalid API key' });
    if (req.url !== '/search') return json(res, 404, { error: 'not found' });
    const n = body.numResults || 6;
    const results = Array.from({ length: Math.min(n, 3) }, (_, i) => ({
      title: `OpenSSL advisory roundup ${i + 1}`,
      url: `https://www.example${i}.com/news/openssl-${i}`,
      publishedDate: `2026-11-0${i + 1}T00:00:00.000Z`,
      author: i === 0 ? 'Security Desk' : null,
      highlights: [`OpenSSL 3.0 branch fix ${i + 1}: upgrade to 3.0.14 or later.`],
      text: 'Long article text about OpenSSL releases. '.repeat(10),
    }));
    return json(res, 200, { requestId: 'mock', results });
  };
}

function llmHandler(log) {
  return async (req, res) => {
    const body = await readJson(req);
    log.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
    if (req.headers.authorization !== `Bearer ${LLM_KEY}`) return json(res, 401, { error: { message: 'Authentication Error, invalid key' } });
    if (req.url !== '/v1/chat/completions') return json(res, 404, { error: { message: `no route ${req.url}` } });
    const user = (body.messages || []).find((m) => m.role === 'user');
    const hasWeb = /\[W1\]/.test(user ? user.content : '');
    const content = [
      '- build-runner-07 runs **openssl 3.0.8** in prod [P1], and lab-pi-11 is on 3.0.2 [P3].',
      hasWeb ? '- Public advisories say upgrade to 3.0.14 or later [W1, W2].' : '- No live web context was available.',
      '- A recent TLS incident followed a partial upgrade [P4]; plan the rollout carefully [P1][W9].',
    ].join('\n');
    return json(res, 200, { id: 'mock', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] });
  };
}

function listen(handler, port) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

async function startMocks({ esPort = 0, exaPort = 0, llmPort = 0 } = {}) {
  const logs = { es: [], exa: [], llm: [] };
  const es = await listen(esHandler(logs.es), esPort);
  const exa = await listen(exaHandler(logs.exa), exaPort);
  const llm = await listen(llmHandler(logs.llm), llmPort);
  const url = (s) => `http://127.0.0.1:${s.address().port}`;
  return {
    logs,
    urls: { es: url(es), exa: url(exa), llm: url(llm) },
    keys: { es: ES_KEY, exa: EXA_KEY, llm: LLM_KEY },
    close: () => Promise.all([es, exa, llm].map((s) => new Promise((r) => s.close(r)))),
  };
}

module.exports = { startMocks };

if (require.main === module) {
  startMocks({ esPort: 19200, exaPort: 19300, llmPort: 19400 }).then((m) => {
    console.log('Mock services running:');
    console.log(`  ES_URL=${m.urls.es}  ES_API_KEY=${m.keys.es}`);
    console.log(`  EXA_BASE_URL=${m.urls.exa}  EXA_API_KEY=${m.keys.exa}`);
    console.log(`  LLM_BASE_URL=${m.urls.llm}  LLM_API_KEY=${m.keys.llm}`);
    const orig = m.logs.es.push.bind(m.logs.es);
    m.logs.es.push = (e) => { console.log(`[mock-es] ${e.method} ${e.url} ${e.body ? JSON.stringify(e.body) : ''}`); return orig(e); };
  });
}
