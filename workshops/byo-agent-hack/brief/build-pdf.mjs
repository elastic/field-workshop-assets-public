// Render each slide with Puppeteer (waits for the entrance animations) and print a 1280x720 PDF, one page per slide.
// Run: node build-pdf.mjs   (uses the puppeteer bundled with the global fslides install; needs pdfunite)
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { readdirSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
const require = createRequire('/opt/homebrew/lib/node_modules/fslides/package.json');
const puppeteer = require('puppeteer');
const here = dirname(fileURLToPath(import.meta.url));
const slides = readdirSync(join(here, 'slides')).filter(f => /^\d.*\.html$/.test(f)).sort();
const tmp = mkdtempSync(join(tmpdir(), 'byoa-brief-'));
// 'shell' (old headless) keeps requestAnimationFrame running, so the JS-driven iso scenes and labels finish
const browser = await puppeteer.launch({ headless: 'shell' });
const parts = [];
for (const [i, f] of slides.entries()) {
  const page = await browser.newPage(); await page.bringToFront();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('file://' + resolve(here, 'slides', f), { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 3500));
  // headless/backgrounded Chrome can leave CSS animations unstarted (content stays opacity:0), so print the final state
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
  await new Promise(r => setTimeout(r, 1500));
  const out = join(tmp, String(i + 1).padStart(2, '0') + '.pdf');
  await page.pdf({ path: out, width: '1280px', height: '720px', printBackground: true, pageRanges: '1' });
  parts.push(out); await page.close();
}
await browser.close();
execFileSync('pdfunite', [...parts, join(here, 'byo-agent-hack-brief.pdf')]);
console.log(`built ${slides.length} slides -> byo-agent-hack-brief.pdf`);
