#!/usr/bin/env node
// Check a mission reference.json against its mappings/ folder (offline, no Elasticsearch needed).
// Usage: node test/validate-config.js ../data/m4-accounts/reference.json [more configs...]
'use strict';

const fs = require('node:fs');
const path = require('node:path');

function fieldType(props, dotted) {
  const parts = dotted.split('.');
  let node = { properties: props };
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (node.properties && node.properties[p]) node = node.properties[p];
    else if (node.fields && node.fields[p]) node = node.fields[p];
    else return null;
  }
  return node.type || (node.properties ? 'object' : null);
}

let problems = 0;
for (const cfgPath of process.argv.slice(2)) {
  const abs = path.resolve(cfgPath);
  const dir = path.dirname(abs);
  console.log(`\n== ${abs}`);
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(abs, 'utf8')); } catch (e) { console.log(`  ERROR not valid JSON: ${e.message}`); problems++; continue; }
  const err = (m) => { problems++; console.log(`  ERROR ${m}`); };
  const warn = (m) => console.log(`  warn  ${m}`);
  for (const k of ['mission', 'title', 'persona', 'money_question', 'money_prompt']) if (!cfg[k]) err(`missing "${k}"`);
  if (!Array.isArray(cfg.examples) || cfg.examples.length < 1) warn('no examples');
  if (!cfg.exa || !cfg.exa.default_query) warn('exa.default_query is empty (Web tab will start blank)');

  for (const ix of cfg.indices || []) {
    const mapFile = path.join(dir, 'mappings', `${ix.name}.json`);
    if (!fs.existsSync(mapFile)) { err(`${ix.name}: no mapping file ${mapFile}`); continue; }
    const props = JSON.parse(fs.readFileSync(mapFile, 'utf8')).mappings.properties;
    const t = (f) => fieldType(props, f);
    const need = (f, what) => { if (!t(f)) err(`${ix.name}: ${what} "${f}" is not in the mapping`); };
    if (ix.title_field) need(ix.title_field, 'title_field'); else warn(`${ix.name}: no title_field`);
    for (const f of ix.text_fields || []) { need(f, 'text_field'); if (t(f) && t(f) !== 'text') warn(`${ix.name}: text_field "${f}" is ${t(f)}, not text`); }
    if (ix.semantic_field) {
      need(ix.semantic_field, 'semantic_field');
      if (t(ix.semantic_field) && t(ix.semantic_field) !== 'semantic_text') err(`${ix.name}: semantic_field "${ix.semantic_field}" is ${t(ix.semantic_field)}, not semantic_text`);
    } else warn(`${ix.name}: no semantic_field (keyword search only)`);
    for (const f of ix.display_fields || []) need(f, 'display_field');
    for (const f of ix.filters || []) {
      need(f, 'filter');
      const ft = t(f);
      if (ft === 'text') err(`${ix.name}: filter "${f}" is text; use a keyword field (or "${f}.keyword")`);
    }
    const dates = Object.entries(props).filter(([, v]) => v.type === 'date').map(([k]) => k);
    if (ix.date_field) need(ix.date_field, 'date_field');
    else if (dates.length > 1) warn(`${ix.name}: no date_field; several dates (${dates.join(', ')}). The app guesses; set "date_field" to be sure.`);
    const nd = path.join(dir, `${ix.name}.ndjson`);
    const count = fs.existsSync(nd) ? fs.readFileSync(nd, 'utf8').split('\n').filter(Boolean).length : null;
    console.log(`  ok    ${ix.name}${count != null ? ` (${count} docs)` : ' (no ndjson yet)'}`);
  }
}
console.log(problems ? `\n${problems} problem(s)` : '\nAll configs OK');
process.exit(problems ? 1 : 0);
