#!/usr/bin/env node
/* Text-reader benchmark (spec 2026-11-23 section 8): character and word error rates, word-box IoU, time per page and
 * memory for each engine on the fixtures in tests/fixtures/ocr-bench/ (make them with node tests/fixtures/ocr-bench/make.js).
 * Runs the real engines in Chromium (Playwright, the tests' static server). Each engine gets a fresh browser context, so its
 * first read of a language is cold (files fetched from the local server, sessions built); that is reported as firstMs, and
 * every page is then read again warm (ms, the median of --reps reads).
 *
 *   node scripts/ocr-bench.js                                         # every fixture, every engine
 *   node scripts/ocr-bench.js --engines fast,paddle-small --fixtures en-clean,en-poor
 *   node scripts/ocr-bench.js --set hard                              # only the harder pages (benchmark B)
 *   node scripts/ocr-bench.js --patch '{"DET_LIMIT":{"small":960}}' --label det960   # try a default without editing code
 *   node scripts/ocr-bench.js --out bench.json --md table.md
 *
 * Engines (the tiers of LE.ocr, plus the standard reader on its own):
 *   fast           LE.ocr tier 'fast' (classic reader, tessdata_fast)
 *   better         LE.ocr tier 'better' (classic reader, best_int data; fast data where a language has none on disk)
 *   paddle-small   LE.ocrPaddle tier 'small' with no classic line reads (Hindi and Arabic too: their v5 readers alone)
 *   paddle-medium  the same, tier 'medium'
 *   hybrid-small   LE.ocr tier 'small' with the classic data for the languages already loaded, so every route rule runs
 *                  (weak Latin lines read again; Hindi and Arabic lines read by both, the classic reading first)
 *   hybrid-medium  the same, tier 'medium'
 *   auto           LE.ocr tier 'auto' in a fresh context: what the person gets by default (the tier used is recorded)
 *   quick, balanced, best   the three options the panels offer (LE.ocr resolves each per language route; the setup used
 *                  is recorded); balanced and best with the classic data already loaded
 *   small-best, medium-best  the standard reader with best_int data for the classic line reads
 * An engine without its files for a fixture's language is skipped and listed as such.
 * --patch: JSON merged into LE.ocrPaddle before reading: DET_LIMIT {small, medium}, SPACE {k, min, max, none, digitK, ...},
 *   CAL {paddle:{a,b}, tesseract:{a,b}}, routes {<lang>: {rec, below, always, tessFirst}} (null removes a field).
 * Metrics: CER and WER are edit distances over the whole page text (whitespace collapsed; reading order counts), divided by
 * the true length. IoU: for each true word, the best IoU with any word box the engine returned, averaged. Time: ms per page.
 * Memory: heapMB is the page's JS heap (performance.memory); procMB is the peak working set of all the browser's processes
 * (workers and WebAssembly included) sampled about every half second during the reads, and idleMB the same with the page
 * open before the first read (Windows only, else empty). Only the processes of this run's browser are counted.
 * Document text is our own (tests/fixtures/ocr-bench/make.js); BENCH_TEXT=1 keeps each read's text in --out.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const h = require('../tests/lib/harness');

const ROOT = path.resolve(__dirname, '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'ocr-bench');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; }

/* ---------- metrics ---------- */
function lev(a, b) {
  const n = a.length, m = b.length;
  if (!n) return m; if (!m) return n;
  let prev = new Uint32Array(m + 1), cur = new Uint32Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    const t = prev; prev = cur; cur = t;
  }
  return prev[m];
}
const norm = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const CJK = /[぀-ヿ㐀-鿿가-힯]/;
function cer(truth, got) { const a = Array.from(norm(truth)), b = Array.from(norm(got)); return a.length ? lev(a, b) / a.length : 0; }
function wer(truth, got, cjk) {
  /* CJK has no spaces: words are the characters there */
  const split = (s) => cjk ? Array.from(norm(s).replace(/\s/g, '')) : norm(s).split(' ').filter(Boolean);
  const a = split(truth), b = split(got);
  return a.length ? lev(a, b) / a.length : 0;
}
function iou(a, b) {
  const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i;
  return u > 0 ? i / u : 0;
}
function boxIoU(truth, words) {
  const boxes = (words || []).map((w) => [w.bbox.x0, w.bbox.y0, w.bbox.x1, w.bbox.y1]);
  const all = [];
  truth.lines.forEach((l) => l.words.forEach((w) => all.push(w.box)));
  if (!all.length) return null;
  let s = 0;
  all.forEach((t) => { let best = 0; boxes.forEach((b) => { const v = iou(t, b); if (v > best) best = v; }); s += best; });
  return s / all.length;
}

/* ---------- which files are on disk ---------- */
const TESS_ID = { eng: 'eng', spa: 'spa', por: 'por', fra: 'fra', deu: 'deu', hin: 'hin', ara: 'ara', kor: 'kor', chi_sim: 'chi_sim', jpn: 'jpn', rus: 'rus' };
function tessAvailable(langs) {
  return langs.every((l) => TESS_ID[l] && (l === 'eng' ? fs.existsSync(path.join(ROOT, 'assets/models/ocr/eng.traineddata')) : fs.existsSync(path.join(ROOT, 'assets/models/ocr/more', l + '.traineddata'))));
}
function bestAvailable(langs) { return langs.every((l) => fs.existsSync(path.join(ROOT, 'assets/models/ocr/best', l + '.traineddata'))); }
function paddleAvailable(langs, tier) {
  const files = [tier === 'medium' ? 'ppocr6-medium-det' : 'ppocr6-small-det'];
  const map = { hin: 'ppocr5-devanagari-rec', mar: 'ppocr5-devanagari-rec', nep: 'ppocr5-devanagari-rec', kor: 'ppocr5-korean-rec', ara: 'ppocr5-arabic-rec', fas: 'ppocr5-arabic-rec', urd: 'ppocr5-arabic-rec' };
  langs.forEach((l) => files.push(map[l] || (tier === 'medium' ? 'ppocr6-medium-rec' : 'ppocr6-small-rec')));
  return files.every((f) => fs.existsSync(path.join(ROOT, 'assets/models/ocr/paddle', f + '.onnx')));
}
const ENGINES = {
  fast: { ok: (f) => tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'fast' }) },
  better: { ok: (f) => tessAvailable(f.langs) && bestAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'better' }) },
  'paddle-small': { ok: (f) => paddleAvailable(f.langs, 'small'), opts: () => ({ kind: 'paddle', tier: 'small' }) },
  'paddle-medium': { ok: (f) => paddleAvailable(f.langs, 'medium'), opts: () => ({ kind: 'paddle', tier: 'medium' }) },
  'hybrid-small': { ok: (f) => paddleAvailable(f.langs, 'small') && tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'small', preload: true }) },
  'hybrid-medium': { ok: (f) => paddleAvailable(f.langs, 'medium') && tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'medium', preload: true }) },
  auto: { ok: (f) => paddleAvailable(f.langs, 'small') || tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'auto' }) },
  /* the three options the person picks from (LE.ocr tiers quick, balanced, best: one setup per language route), with the
     classic data for the languages already on the device, as for a returning visitor */
  quick: { ok: (f) => tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'quick' }) },
  balanced: { ok: (f) => paddleAvailable(f.langs, 'small') && tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'balanced', preload: true }) },
  best: { ok: (f) => paddleAvailable(f.langs, 'medium') && tessAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'best', preload: true }) },
  /* setups compared for Most accurate on languages with no standard reader */
  'small-best': { ok: (f) => paddleAvailable(f.langs, 'small') && tessAvailable(f.langs) && bestAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'small-best', preload: true }) },
  'medium-best': { ok: (f) => paddleAvailable(f.langs, 'medium') && tessAvailable(f.langs) && bestAvailable(f.langs), opts: () => ({ kind: 'ocr', tier: 'medium-best', preload: true }) }
};
/* old names */
ENGINES['tesseract-fast'] = ENGINES.fast; ENGINES['tesseract-best'] = ENGINES.better;

/* ---------- in the page ---------- */
async function setup(page, base, patch) {
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await page.addScriptTag({ url: base + '/assets/js/le-ocr-paddle.js' });
  await page.evaluate((patch) => {
    /* the person has said yes to the downloads: no question in the benchmark */
    if (window.LE && LE.downloads) { LE.downloads.request = async () => true; LE.downloads.confirm = async () => true; }
    const P = LE.ocrPaddle;
    if (!patch) return;
    ['DET_LIMIT', 'SPACE'].forEach((k) => { if (patch[k]) Object.assign(P[k], patch[k]); });
    if (patch.CAL) Object.keys(patch.CAL).forEach((e) => Object.assign(P.CAL[e], patch.CAL[e]));
    if (patch.routes) Object.keys(patch.routes).forEach((id) => {
      /* the Latin languages share one rule object, so a change to one of them (eng) applies to all of them */
      const i = P.ROUTES.findIndex((r) => r.id === id);
      if (i >= 0) Object.keys(patch.routes[id]).forEach((k) => { const v = patch.routes[id][k]; if (v === null) delete P.ROUTES[i][k]; else P.ROUTES[i][k] = v; });
    });
  }, patch || null);
}

async function readInPage(page, url, o, langs) {
  return page.evaluate(async ({ url, o, langs }) => {
    const img = new Image(); img.src = url; await img.decode();
    if (o.preload && !window.__preloaded) { await LE.ocr.load(langs.join('+')); window.__preloaded = langs.join('+'); }
    const t0 = performance.now();
    let r;
    if (o.kind === 'ocr') r = await LE.ocr.recognize(img, { langs, tier: o.tier, confirmed: true, quiet: true });
    else r = await LE.ocrPaddle.recognize(img, { langs, tier: o.tier, confirmed: true, quiet: true });
    const ms = performance.now() - t0;
    const engines = {};
    (r.lines || []).forEach((l) => { engines[l.engine || r.engine || 'tesseract'] = (engines[l.engine || r.engine || 'tesseract'] || 0) + 1; });
    return { ms, text: r.lines && r.lines.length && r.lines[0].text != null ? r.lines.map((l) => l.text).join('\n') : r.text, words: r.words.map((w) => ({ bbox: w.bbox })),
      engine: r.engine || 'tesseract', tier: r.tier || o.tier, fallback: r.fallback || null, lineEngines: engines, skew: r.skew,
      heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null, timings: r.timings || null };
  }, { url, o, langs });
}

/* ---------- memory of the browser's processes (Windows) ---------- */
/* Only this run's browser: its main process carries --le-bench=<tag> on its command line, and every process below it
   (renderers, the GPU and utility processes, so the workers too) counts. Other Playwright runs on the machine do not. */
const BENCH_TAG = 'b' + process.pid;
function memSampler() {
  if (process.platform !== 'win32') return { reset() {}, peak: () => null, stop() {} };
  const cmd = "while ($true) { $all = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CommandLine,WorkingSetSize; " +
    "$root = $all | Where-Object { $_.CommandLine -like '*--le-bench=" + BENCH_TAG + "*' } | Select-Object -First 1; $s = 0; " +
    "if ($root) { $ids = @{}; $ids[$root.ProcessId] = 1; $more = $true; while ($more) { $more = $false; foreach ($p in $all) { if (-not $ids.ContainsKey($p.ProcessId) -and $ids.ContainsKey($p.ParentProcessId)) { $ids[$p.ProcessId] = 1; $more = $true } } }; " +
    "foreach ($p in $all) { if ($ids.ContainsKey($p.ProcessId)) { $s += $p.WorkingSetSize } } }; [Console]::Out.WriteLine([string]$s); Start-Sleep -Milliseconds 150 }";
  const ps = spawn('powershell.exe', ['-NoProfile', '-Command', cmd], { stdio: ['ignore', 'pipe', 'ignore'] });
  let peak = 0, buf = '';
  ps.stdout.on('data', (d) => { buf += d; const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach((l) => { const v = +l; if (v > peak) peak = v; }); });
  return { reset() { peak = 0; }, peak: () => peak ? +(peak / 1048576).toFixed(0) : null, stop() { try { ps.kill(); } catch (e) { /* gone */ } } };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

async function main() {
  const idx = path.join(FIX, 'index.json');
  if (!fs.existsSync(idx)) throw new Error('No fixtures: run node tests/fixtures/ocr-bench/make.js first');
  const index = JSON.parse(fs.readFileSync(idx, 'utf8'));
  const engines = String(arg('engines', 'fast,better,paddle-small,paddle-medium,hybrid-small,hybrid-medium,auto')).split(',').filter(Boolean);
  const pickF = arg('fixtures', ''), set = arg('set', ''), reps = Math.max(1, +arg('reps', '1'));
  const patch = arg('patch', '') ? JSON.parse(arg('patch')) : null, label = arg('label', patch ? 'patched' : 'default');
  const fixtures = index.fixtures.filter((f) => (!pickF || pickF.split(',').includes(f.id)) && (!set || (set === 'hard' ? f.hard : !f.hard)))
    .map((f) => JSON.parse(fs.readFileSync(path.join(FIX, f.id + '.json'), 'utf8')));
  engines.forEach((e) => { if (!ENGINES[e]) throw new Error('Unknown engine ' + e + ' (' + Object.keys(ENGINES).join(', ') + ')'); });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch({ args: ['--enable-precise-memory-info', '--le-bench=' + BENCH_TAG] });
  const mem = memSampler();
  const results = [];
  for (const e of engines) {
    const E = ENGINES[e];
    /* one context per engine and language set: the first read is cold, and a preloaded classic reader matches the page */
    const groups = [];
    fixtures.forEach((f) => { const k = f.langs.join('+'); let g = groups.find((x) => x.k === k); if (!g) groups.push(g = { k, list: [] }); g.list.push(f); });
    for (const g of groups) {
      let page = null;
      for (const f of g.list) {
        const row = { label, engine: e, fixture: f.id, kind: f.kind, lang: f.lang };
        if (!E.ok(f)) { row.skipped = 'files missing for ' + f.langs.join('+'); results.push(row); console.log(e.padEnd(14) + f.id.padEnd(16) + 'skipped (' + row.skipped + ')'); continue; }
        const url = base + '/tests/fixtures/ocr-bench/' + f.image, o = E.opts(f);
        try {
          if (!page) {
            page = await h.open(browser, base, '/labs/pdf-ocr/');
            await setup(page, base, patch);
            await sleep(400);
            mem.reset(); await sleep(700);
            row.idleMB = mem.peak();
            const w = await readInPage(page, url, o, f.langs);
            row.firstMs = Math.round(w.ms);
          }
          mem.reset();
          const times = [];
          let r = null;
          for (let i = 0; i < reps; i++) { r = await readInPage(page, url, o, f.langs); times.push(r.ms); }
          await sleep(350);
          const cjk = CJK.test(f.text) && !/[가-힯]/.test(f.text);
          Object.assign(row, { cer: cer(f.text, r.text), wer: wer(f.text, r.text, cjk), iou: boxIoU(f, r.words), ms: Math.round(median(times)), heapMB: r.heapMB && +r.heapMB.toFixed(1),
            procMB: mem.peak(), used: r.engine, tier: r.tier, fallback: r.fallback, lineEngines: r.lineEngines, skew: r.skew, timings: r.timings });
          if (process.env.BENCH_TEXT) row.text = r.text;
          console.log(e.padEnd(14) + f.id.padEnd(16) + 'CER ' + (row.cer * 100).toFixed(2).padStart(6) + '%  WER ' + (row.wer * 100).toFixed(2).padStart(6) + '%  IoU ' + (row.iou == null ? '  -  ' : row.iou.toFixed(3)) + '  ' + String(row.ms).padStart(6) + ' ms' +
            (row.firstMs ? '  cold ' + row.firstMs + ' ms' : '') + (row.procMB ? '  ' + row.procMB + ' MB' : '') + '  [' + row.tier + '/' + row.used + ']');
        } catch (err) {
          row.error = String(err && err.message || err).slice(0, 200);
          console.log(e.padEnd(14) + f.id.padEnd(16) + 'error: ' + row.error);
        }
        results.push(row);
      }
      if (page) await page.context().close();
    }
  }
  mem.stop();
  await browser.close(); server.close();
  const out = arg('out', '');
  if (out) fs.writeFileSync(path.resolve(out), JSON.stringify({ date: new Date().toISOString(), label, patch, engines, results }, null, 1) + '\n');
  const md = arg('md', '');
  if (md) {
    const pct = (v) => v == null ? '' : (v * 100).toFixed(1) + '%';
    const lines = ['| Fixture | Engine | CER | WER | Word-box IoU | ms/page warm | cold | peak MB |', '|---|---|---|---|---|---|---|---|'];
    results.forEach((r) => lines.push('| ' + r.fixture + ' | ' + r.engine + ' | ' + (r.skipped ? 'skipped: ' + r.skipped : r.error ? 'error' : pct(r.cer)) + ' | ' + pct(r.wer) + ' | ' + (r.iou == null ? '' : r.iou.toFixed(3)) + ' | ' + (r.ms == null ? '' : r.ms) + ' | ' + (r.firstMs || '') + ' | ' + (r.procMB || '') + ' |'));
    fs.writeFileSync(path.resolve(md), '# Text reader benchmark (' + new Date().toISOString().slice(0, 10) + ')\n\nGenerated by `node scripts/ocr-bench.js`. Fixtures: `tests/fixtures/ocr-bench/` (our own text). Chromium, one thread.\n\n' + lines.join('\n') + '\n');
  }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { cer, wer, iou, boxIoU, lev };
