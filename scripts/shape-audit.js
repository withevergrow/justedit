#!/usr/bin/env node
/* Shape generator quality audit (no browser needed for the numbers).

   node scripts/shape-audit.js                      fail rate of Randomise per family, and every preset and mix
   node scripts/shape-audit.js --n 300 --only tiles,rose
   node scripts/shape-audit.js --sheet out/dir       also writes a contact sheet per family (HTML, and PNG when Playwright is there)
   node scripts/shape-audit.js --raw                 measures the plain draw (no quality gate), to see what the gate catches

   A "random" here is what the studio's Randomise button does: LE.shapes.random(spec) from the family's default spec,
   with the palette cycled across all palettes and the family's default fill, plus Mix fill for multi-colour families. */
'use strict';
const fs = require('fs');
const path = require('path');
global.window = global;
require('../assets/js/le-shapes-cool.js');
require('../assets/js/le-shapes.js');
const S = global.LE.shapes;

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const N = +opt('n', 120);
const only = opt('only', '') ? String(opt('only')).split(',') : null;
const sheetDir = opt('sheet', '');
const raw = !!opt('raw', false);

function draws(F, n) {
  const out = [];
  const fills = F.multi ? ['palette', null] : [null];
  for (let k = 0; k < n; k++) {
    const pal = S.palettes[k % S.palettes.length].id, fill = fills[Math.floor(k / S.palettes.length) % fills.length];
    const base = S.spec(F.id, { style: Object.assign({ palette: pal }, fill ? { fill } : {}) });
    const rnd = S.rng(1000 + k * 7919);
    out.push(raw && S.randomRaw ? S.randomRaw(base, rnd) : S.random(base, rnd));
  }
  return out;
}

const report = [];
let totalFail = 0, total = 0;
const t0 = Date.now();
S.families.forEach((F) => {
  if (only && only.indexOf(F.id) < 0) return;
  const t1 = Date.now();
  const specs = draws(F, F.heavy ? Math.min(N, 40) : N);
  const res = specs.map((s) => ({ s, q: S.quality(s) }));
  const fails = res.filter((r) => !r.q.ok);
  const why = {};
  fails.forEach((r) => r.q.fails.forEach((w) => { why[w] = (why[w] || 0) + 1; }));
  const presets = S.presets.filter((p) => p.family === F.id).map((p) => ({ id: p.id, q: S.quality(S.presetSpec(p)) }));
  totalFail += fails.length; total += res.length;
  report.push({ id: F.id, n: res.length, fail: fails.length, why, ms: Date.now() - t1, presetFails: presets.filter((p) => !p.q.ok).map((p) => p.id + ' (' + p.q.fails.join(', ') + ')') });
  console.log(F.id.padEnd(14), String(fails.length).padStart(4) + '/' + String(res.length).padEnd(4), ((Date.now() - t1) / res.length).toFixed(0).padStart(5) + ' ms', JSON.stringify(why), presets.filter((p) => !p.q.ok).length ? ' PRESET FAILS: ' + presets.filter((p) => !p.q.ok).map((p) => p.id + ' ' + p.q.fails.join('/')).join('; ') : '');
  if (sheetDir) writeSheet(F, res);
});
if (!only) {
  const mixFails = S.mixes.map((m) => ({ id: m.id, q: S.quality(m.mix) })).filter((r) => !r.q.ok);
  console.log('mixes'.padEnd(14), mixFails.length + '/' + S.mixes.length, mixFails.map((r) => r.id + ' ' + r.q.fails.join('/')).join('; '));
}
console.log('total', totalFail + '/' + total, 'failed', ((Date.now() - t0) / 1000).toFixed(1) + ' s');

function writeSheet(F, res) {
  fs.mkdirSync(sheetDir, { recursive: true });
  const cells = res.slice(0, 60).map((r, k) => {
    const m = r.q.m || {};
    const label = (r.q.ok ? 'ok' : r.q.fails.join(', ')) + ' | ink ' + (m.ink || 0).toFixed(2) + ' dom ' + (m.dominant || 0).toFixed(2) + ' edg ' + (m.edges || 0).toFixed(3) + ' col ' + m.colours + ' pd ' + (m.pairDist || 0).toFixed(0);
    return '<figure class="' + (r.q.ok ? 'ok' : 'bad') + '"><div>' + S.svg(r.s, { size: 220 }) + '</div><figcaption>#' + k + ' ' + label + '<br><code>' + JSON.stringify(r.s.p).replace(/</g, '') + ' s' + r.s.seed + ' ' + r.s.style.palette + '/' + r.s.style.fill + '</code></figcaption></figure>';
  }).join('');
  const html = '<!doctype html><meta charset="utf-8"><title>' + F.id + '</title><style>body{font:11px system-ui;margin:12px;background:#ddd}main{display:grid;grid-template-columns:repeat(6,230px);gap:8px}figure{margin:0;background:repeating-conic-gradient(#f4f4f4 0 25%,#e6e6e6 0 50%) 0 0/16px 16px;padding:4px;border:3px solid #3a3}figure.bad{border-color:#d22}figure div{height:220px;display:grid;place-items:center}figure svg{max-width:220px;max-height:220px}figcaption{background:#fff;padding:2px;word-break:break-all}</style><h1>' + F.name + '</h1><main>' + cells + '</main>';
  fs.writeFileSync(path.join(sheetDir, F.id + '.html'), html);
}

if (sheetDir) {
  (async () => {
    let chromium;
    try { ({ chromium } = require('playwright')); } catch (e) { return; }
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    for (const r of report) {
      await page.goto('file://' + path.resolve(sheetDir, r.id + '.html'));
      await page.screenshot({ path: path.join(sheetDir, r.id + '.png'), fullPage: true });
    }
    await browser.close();
  })();
}
