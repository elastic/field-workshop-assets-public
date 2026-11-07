// Reference app UI. No framework, no build step.
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const main = $('#main');
  const state = { config: null, tab: 'money', panes: {}, money: null };

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // Escape everything, then let the server's <mark> highlight tags through.
  const escMarked = (s) => esc(s).replace(/&lt;(\/?)mark&gt;/g, '<$1mark>');

  function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  function fmtDate(s) {
    if (!s) return '';
    const d = new Date(s);
    if (isNaN(d)) return String(s);
    // UTC so a date-only value like 2026-10-21 never shows as Oct 20 west of Greenwich.
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function fmtMs(ms) { return ms == null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`; }
  function humanField(f) { return String(f).split('.').pop().replace(/_/g, ' '); }

  async function api(path, opts) {
    let res;
    try {
      res = await fetch(path, opts);
    } catch (e) {
      throw { error: 'Could not reach the reference app server.', hint: 'Is `node server.js` still running in the Terminal?' };
    }
    let json = null;
    try { json = await res.json(); } catch { /* ignore */ }
    if (!res.ok) throw json || { error: `Request failed (${res.status})` };
    return json;
  }

  function errorHtml(err, source) {
    const e = err || {};
    const msg = e.error || e.message || String(err);
    return `<div class="error" role="alert">${source ? `<strong>${esc(source)}:</strong> ` : ''}${esc(msg)}${
      e.hint ? `<div class="hint">${esc(e.hint)}</div>` : ''}</div>`;
  }

  function exaOffHtml(message) {
    return `<div class="callout"><h3>Live web results are off</h3>${esc(message || 'Run set-exa-key <key> in the Terminal to enable live web results')
      .replace('set-exa-key &lt;key&gt;', '<code>set-exa-key &lt;key&gt;</code>')}
      <div style="margin-top:10px"><button class="btn ghost" data-action="recheck">I set the key, check again</button></div></div>`;
  }

  // ---------- cards ----------
  function privateCard(hit, { label } = {}) {
    const ix = state.config.indices.find((i) => i.name === hit.index) || {};
    const prose = new Set(ix.text_fields || []);
    const pills = Object.entries(hit.display_fields || {})
      // The title is the heading, and prose fields already show up as the snippet.
      .filter(([k]) => k !== ix.title_field && !(prose.has(k) && hit.snippet))
      .map(([k, v]) => {
        const shown = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/.test(v) && v.length <= 30 ? fmtDate(v) : v;
        const short = shown.length > 80 ? `${shown.slice(0, 77)}…` : shown;
        return `<span class="pill" ${short !== v ? `title="${esc(v)}"` : ''}><b>${esc(humanField(k))}</b>${esc(short)}</span>`;
      }).join('');
    return `<article class="card hit private" ${label ? `id="ev-${label}"` : ''}>
      <div class="hit-top">
        ${label ? `<span class="cite p label">${label}</span>` : ''}
        <div style="min-width:0">
          <div class="hit-title">${esc(hit.title)}</div>
          <div class="src"><span class="idx">${esc(hit.index_label || hit.index)}</span>
            <span class="sep">·</span><span>${esc(hit.index)}</span>
            ${hit.date ? `<span class="sep">·</span><span>${esc(fmtDate(hit.date))}</span>` : ''}
            <span class="sep">·</span><span title="document id">id ${esc(hit.doc_id)}</span></div>
        </div>
      </div>
      ${pills ? `<div class="pills">${pills}</div>` : ''}
      ${hit.snippet ? `<div class="snippet">${hit.snippet_marked ? escMarked(hit.snippet) : esc(hit.snippet)}</div>` : ''}
    </article>`;
  }

  function webCard(r, { label } = {}) {
    let safeUrl = '#';
    try { const u = new URL(r.url); if (u.protocol === 'https:' || u.protocol === 'http:') safeUrl = u.href; } catch { /* keep # */ }
    return `<article class="card hit public" ${label ? `id="ev-${label}"` : ''}>
      <div class="hit-top">
        ${label ? `<span class="cite w label">${label}</span>` : ''}
        <div style="min-width:0">
          <a class="hit-title" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>
          <div class="src"><span class="dom">${esc(r.domain || 'web')}</span>
            ${r.publishedDate ? `<span class="sep">·</span><span>${esc(fmtDate(r.publishedDate))}</span>` : ''}
            ${r.author ? `<span class="sep">·</span><span>${esc(r.author)}</span>` : ''}</div>
        </div>
      </div>
      ${r.snippet ? `<div class="snippet">${esc(r.snippet)}</div>` : ''}
    </article>`;
  }

  function skeletons(n) { return Array.from({ length: n }, () => '<div class="skel card"></div>').join(''); }

  // ---------- answer markdown (tiny, safe) ----------
  function renderAnswer(md, labels) {
    const inline = (s) => {
      let out = esc(s)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
      // Citations: [P1], [W2], [P1, W3], [P1][W2]
      out = out.replace(/\[((?:[PW]\d+)(?:\s*[,;]\s*[PW]\d+)*)\]/g, (_, group) =>
        group.split(/\s*[,;]\s*/).map((c) => {
          const cls = c[0] === 'P' ? 'p' : 'w';
          return labels.has(c)
            ? `<button type="button" class="cite ${cls}" data-cite="${c}" title="Jump to ${c}">${c}</button>`
            : `<span class="cite missing" title="No evidence with this label">${c}</span>`;
        }).join(''));
      return out;
    };
    const lines = String(md || '').split(/\r?\n/);
    let html = '', list = null;
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const raw of lines) {
      const line = raw.trimEnd();
      let m;
      if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = line.match(/^#{1,6}\s+(.*)$/))) { close(); html += `<h3>${inline(m[1])}</h3>`; }
      else if (!line.trim()) { close(); }
      else { close(); html += `<p>${inline(line)}</p>`; }
    }
    close();
    return html;
  }

  function flashEvidence(label) {
    const el = document.getElementById(`ev-${label}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1800);
  }

  // ---------- header + tabs ----------
  function renderHeader() {
    const c = state.config;
    document.title = c.title ? `${c.title} · Reference` : 'Reference App';
    $('#title').textContent = c.title;
    $('#persona').textContent = c.persona || '';
    $('#mission-tag').textContent = c.mission ? `Bring Your Own Agent · ${c.mission}` : 'Bring Your Own Agent';
    const banner = $('#banner');
    if (c.banner) { banner.textContent = c.banner; banner.hidden = false; } else banner.hidden = true;
    const f = c.flags;
    $('#status-pills').innerHTML =
      `<span class="flag ${f.elastic ? '' : 'off'}">Elastic ${f.elastic ? 'connected' : 'not set'}</span>` +
      `<span class="flag ${f.exa ? '' : 'off'}">Exa ${f.exa ? 'on' : 'off'}</span>` +
      `<span class="flag ${f.llm ? '' : 'off'}">LLM ${f.llm ? esc(c.llm_model || 'on') : 'off'}</span>`;
  }

  function tabList() {
    return [
      { id: 'money', label: 'Money question', kind: 'answer' },
      ...state.config.indices.map((ix) => ({ id: `idx:${ix.name}`, label: ix.label, kind: 'private', ix })),
      { id: 'web', label: 'Web', kind: 'public' },
    ];
  }

  function renderTabs() {
    $('#tabs').innerHTML = tabList().map((t) => `<button class="tab" role="tab" data-tab="${esc(t.id)}" aria-selected="${t.id === state.tab}">
      ${t.kind === 'private' ? '<span class="swatch teal"></span>' : t.kind === 'public' ? '<span class="swatch amber"></span>' : ''}${esc(t.label)}</button>`).join('');
  }

  function selectTab(id, { push = true } = {}) {
    if (!tabList().some((t) => t.id === id)) id = 'money';
    state.tab = id;
    renderTabs();
    if (push) history.replaceState(null, '', `#${encodeURIComponent(id)}`);
    for (const el of main.children) el.hidden = el.dataset.pane !== id;
    let pane = state.panes[id];
    if (!pane) {
      pane = document.createElement('section');
      pane.dataset.pane = id;
      main.appendChild(pane);
      state.panes[id] = pane;
      if (id === 'money') buildMoney(pane);
      else if (id === 'web') buildWeb(pane);
      else buildIndex(pane, state.config.indices.find((ix) => `idx:${ix.name}` === id));
    }
    pane.hidden = false;
  }

  // ---------- Money question ----------
  function flowHtml(status = {}) {
    const c = state.config;
    const n = c.indices.length;
    const node = (cls, title, meta) => `<span class="node ${cls}">${title}${meta ? ` <span class="meta">${meta}</span>` : ''}</span>`;
    return node(`private ${status.p || ''}`, 'Private · Elastic', status.pMeta || `${n} ${n === 1 ? 'index' : 'indices'}`) +
      '<span class="op">+</span>' +
      node(`public ${c.flags.exa ? '' : 'off'} ${status.w || ''}`, 'Public · Exa', status.wMeta || (c.flags.exa ? 'live web' : 'off')) +
      '<span class="op">→</span>' +
      node(`ans ${c.flags.llm ? '' : 'off'} ${status.a || ''}`, 'Answer', status.aMeta || (c.flags.llm ? 'joined + cited' : 'evidence only'));
  }

  function buildMoney(pane) {
    const c = state.config;
    pane.innerHTML = `
      <div class="card hero">
        <div class="hero-label">The money question</div>
        <form class="ask" id="ask-form">
          <textarea id="ask-q" rows="2" aria-label="Question" placeholder="Ask something that needs both your private data and the live web">${esc(c.money_question)}</textarea>
          <button class="btn big" type="submit" id="ask-btn">Answer it</button>
        </form>
        ${c.examples.length ? `<div class="chips">${c.examples.map((e) => `<button type="button" class="chip" data-example="${esc(e)}">${esc(e)}</button>`).join('')}</div>` : ''}
        <div class="flow" id="flow">${flowHtml()}</div>
      </div>
      <div id="answer-area"></div>`;
    const form = $('#ask-form', pane);
    const ta = $('#ask-q', pane);
    form.addEventListener('submit', (e) => { e.preventDefault(); ask(ta.value); });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !e.shiftKey)) { e.preventDefault(); ask(ta.value); } });
    pane.addEventListener('click', (e) => {
      const ex = e.target.closest('[data-example]');
      if (ex) { ta.value = ex.dataset.example; ask(ta.value); return; }
      const cite = e.target.closest('[data-cite]');
      if (cite) flashEvidence(cite.dataset.cite);
    });
  }

  async function ask(question) {
    question = String(question || '').trim();
    if (!question) return;
    const pane = state.panes.money;
    const area = $('#answer-area', pane);
    const btn = $('#ask-btn', pane);
    const flow = $('#flow', pane);
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Working';
    flow.innerHTML = flowHtml({ p: 'busy', w: state.config.flags.exa ? 'busy' : '', a: '', pMeta: 'searching…', wMeta: state.config.flags.exa ? 'searching…' : 'off', aMeta: 'waiting' });
    area.innerHTML = `
      <div class="card answer"><div class="answer-head"><h2>Answer</h2><div class="stats"><span class="stat">Searching Elastic and Exa in parallel, then writing the answer…</span></div></div>
        <div class="skel line" style="width:92%"></div><div class="skel line" style="width:80%"></div><div class="skel line" style="width:86%"></div></div>
      <div class="evidence">
        <div><div class="col-head private">Private (Elastic)</div><div class="stack">${skeletons(3)}</div></div>
        <div><div class="col-head public">Public (Exa)</div><div class="stack">${skeletons(3)}</div></div>
      </div>`;
    const token = (state.askToken = Symbol('ask'));
    try {
      const r = await api('/api/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) });
      if (token !== state.askToken) return;
      renderAnswerResult(r);
    } catch (err) {
      if (token !== state.askToken) return;
      flow.innerHTML = flowHtml();
      area.innerHTML = `<div style="margin-top:20px">${errorHtml(err)}</div>`;
    } finally {
      if (token === state.askToken) { btn.disabled = false; btn.textContent = 'Answer it'; }
    }
  }

  function renderAnswerResult(r) {
    const pane = state.panes.money;
    const area = $('#answer-area', pane);
    const t = r.timings || {};
    const labels = new Set([...r.private.map((p) => p.label), ...r.web.map((w) => w.label)]);
    const cited = new Set((r.answer || '').match(/[PW]\d+/g) || []);
    const citedP = [...cited].filter((c) => c[0] === 'P' && labels.has(c)).length;
    const citedW = [...cited].filter((c) => c[0] === 'W' && labels.has(c)).length;

    $('#flow', pane).innerHTML = flowHtml({
      pMeta: `${r.private.length} hits · ${fmtMs(t.elastic)}`,
      wMeta: r.web_disabled ? 'off' : `${r.web.length} results · ${fmtMs(t.exa)}`,
      aMeta: r.answer ? `${citedP} private + ${citedW} public cited · ${fmtMs(t.llm)}` : 'no LLM answer',
    });

    const errs = (r.errors || []).map((e) => errorHtml(e, e.source)).join('');
    const answerBlock = r.answer
      ? `<div class="answer-body">${renderAnswer(r.answer, labels)}</div>`
      : '';
    const statsHtml = r.answer
      ? `<span class="stat p">${citedP} private cited</span><span class="stat w">${citedW} public cited</span>${r.model ? `<span class="stat">${esc(r.model)}</span>` : ''}`
      : '<span class="stat">evidence only</span>';

    const privCol = r.private.length
      ? r.private.map((p) => privateCard(p, { label: p.label })).join('')
      : '<div class="empty">No private hits. Try different words, or check the errors above.</div>';
    const webCol = r.web_disabled
      ? exaOffHtml(r.web_message)
      : r.web.length ? r.web.map((w) => webCard(w, { label: w.label })).join('') : '<div class="empty">No web results for this question.</div>';

    area.innerHTML = `
      <div class="card answer">
        <div class="answer-head"><h2>Answer</h2><div class="stats">${statsHtml}</div></div>
        ${answerBlock}
        ${r.message ? `<div class="notice">${esc(r.message)}</div>` : ''}
        ${errs ? `<div class="errors">${errs}</div>` : ''}
      </div>
      <div class="evidence">
        <div><div class="col-head private"><span>Private (Elastic)</span><small>${r.private.length} hits · what only you know</small></div><div class="stack">${privCol}</div></div>
        <div><div class="col-head public"><span>Public (Exa)</span><small>${r.web_disabled ? 'off' : `${r.web.length} results`} · what the world says now</small></div><div class="stack">${webCol}</div></div>
      </div>`;
  }

  // ---------- Index tab ----------
  function buildIndex(pane, ix) {
    pane.innerHTML = `
      <div class="panel-head">
        <div><h2>${esc(ix.label)}</h2><div class="sub">Elastic index <code>${esc(ix.name)}</code></div></div>
        <span class="badge private"><span class="swatch teal"></span>Private · ${ix.semantic ? 'hybrid search (BM25 + semantic, rrf)' : 'keyword search'}</span>
      </div>
      <form class="card search">
        <input type="search" name="q" placeholder="Search ${esc(ix.label)}… (leave empty for newest)" aria-label="Search ${esc(ix.label)}">
        <span class="filters"></span>
        <button class="btn" type="submit">Search</button>
      </form>
      <div class="meta-line"></div>
      <div class="results"></div>`;
    const form = $('form', pane);
    form.addEventListener('submit', (e) => { e.preventDefault(); runIndexSearch(pane, ix); });
    form.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') runIndexSearch(pane, ix); });
    if (ix.filters.length) loadFacets(pane, ix);
    runIndexSearch(pane, ix);
  }

  async function loadFacets(pane, ix) {
    try {
      const r = await api(`/api/facets?index=${encodeURIComponent(ix.name)}`);
      $('.filters', pane).innerHTML = ix.filters.map((f) => {
        const opts = (r.facets[f] || []);
        if (!opts.length) return '';
        return `<select name="filter.${esc(f)}" aria-label="Filter by ${esc(humanField(f))}">
          <option value="">Any ${esc(humanField(f))}</option>
          ${opts.map((o) => `<option value="${esc(o.value)}">${esc(o.value)} (${o.count})</option>`).join('')}</select>`;
      }).join('');
      $('.filters', pane).style.display = 'contents';
    } catch { /* filters are optional */ }
  }

  async function runIndexSearch(pane, ix) {
    const form = $('form', pane);
    const params = new URLSearchParams({ index: ix.name, size: '12' });
    for (const [k, v] of new FormData(form)) if (v) params.set(k, v);
    const metaLine = $('.meta-line', pane);
    const results = $('.results', pane);
    metaLine.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> Searching Elastic…';
    results.innerHTML = skeletons(4);
    const token = (pane._token = Symbol('s'));
    try {
      const r = await api(`/api/search?${params}`);
      if (token !== pane._token) return;
      metaLine.innerHTML = `<span>${r.q ? `${r.total} matches, top ${r.hits.length}` : `${r.hits.length} of ${r.total} documents`}</span>
        <span class="badge private">${esc(r.mode)}</span><span>${fmtMs(r.took_ms)}</span>${r.note ? `<span>${esc(r.note)}</span>` : ''}`;
      results.innerHTML = r.hits.length ? r.hits.map((hit) => privateCard(hit)).join('') : '<div class="empty">No documents matched. Try fewer words or clear the filters.</div>';
    } catch (err) {
      if (token !== pane._token) return;
      metaLine.innerHTML = '';
      results.innerHTML = errorHtml(err, 'Elasticsearch');
    }
  }

  // ---------- Web tab ----------
  function buildWeb(pane) {
    const c = state.config;
    pane.innerHTML = `
      <div class="panel-head">
        <div><h2>Web</h2><div class="sub">Live public results from Exa${c.exa.category ? ` · category <code>${esc(c.exa.category)}</code>` : ''}</div></div>
        <span class="badge public"><span class="swatch amber"></span>Public · what the world says right now</span>
      </div>
      <form class="card search">
        <input type="search" name="q" value="${esc(c.exa.default_query || '')}" placeholder="Search the live web…" aria-label="Search the web">
        <button class="btn" type="submit">Search the web</button>
      </form>
      <div class="meta-line"></div>
      <div class="results"></div>`;
    $('form', pane).addEventListener('submit', (e) => { e.preventDefault(); runWebSearch(pane); });
    if (!c.flags.exa) {
      $('.results', pane).outerHTML = `<div class="results-wrap">${exaOffHtml()}</div><div class="results"></div>`;
    } else if (c.exa.default_query) runWebSearch(pane);
  }

  async function runWebSearch(pane) {
    const q = $('input[name=q]', pane).value.trim();
    if (!q) return;
    const wrap = $('.results-wrap', pane); if (wrap) wrap.remove();
    const metaLine = $('.meta-line', pane);
    const results = $('.results', pane);
    metaLine.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> Asking Exa…';
    results.innerHTML = skeletons(4);
    const token = (pane._token = Symbol('w'));
    try {
      const r = await api(`/api/web?q=${encodeURIComponent(q)}`);
      if (token !== pane._token) return;
      if (r.disabled) { metaLine.innerHTML = ''; results.innerHTML = exaOffHtml(r.message); return; }
      metaLine.innerHTML = `<span>${r.results.length} results</span><span class="badge public">Exa · auto</span><span>${fmtMs(r.took_ms)}</span>`;
      results.innerHTML = r.results.length ? r.results.map((x) => webCard(x)).join('') : '<div class="empty">No web results. Try a broader query.</div>';
    } catch (err) {
      if (token !== pane._token) return;
      metaLine.innerHTML = '';
      results.innerHTML = errorHtml(err, 'Exa');
    }
  }

  // ---------- boot ----------
  async function loadConfig() {
    state.config = await api('/api/config');
    renderHeader();
  }

  document.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { selectTab(tab.dataset.tab); return; }
    const recheck = e.target.closest('[data-action="recheck"]');
    if (recheck) {
      recheck.disabled = true;
      try {
        await loadConfig();
        if (state.config.flags.exa) {
          // Rebuild the panes that depend on Exa.
          for (const id of ['web', 'money']) { if (state.panes[id]) { state.panes[id].remove(); delete state.panes[id]; } }
          selectTab(state.tab, { push: false });
        } else {
          recheck.textContent = 'Still no key. Run set-exa-key <key>, then try again';
          recheck.disabled = false;
        }
      } catch { recheck.disabled = false; }
    }
  });

  window.addEventListener('hashchange', () => selectTab(decodeURIComponent(location.hash.slice(1)), { push: false }));

  (async () => {
    try {
      await loadConfig();
      main.innerHTML = '';
      renderTabs();
      selectTab(decodeURIComponent(location.hash.slice(1)) || 'money', { push: false });
    } catch (err) {
      $('#title').textContent = 'Reference app';
      main.innerHTML = errorHtml(err, 'Could not load the mission config');
    }
  })();
})();
