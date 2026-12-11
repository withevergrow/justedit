/* The compressed AI engine on many browsers and devices, with real cut-outs (not part of tests/run.js; by hand):
     node tests/engine-matrix.js [matrix] [webkit] [memory] [twenty] [gpu]
   Prints one line a run. Chrome and Edge runs need them installed; gpu needs a graphics card;
   a WebKit kept beside Playwright needs PLAYWRIGHT_BROWSERS_PATH=0.
   LE_MODELS_FROM=<another checkout> lets it read the git-ignored models (assets/models/pro, upscale). */
'use strict';
const pw = require('playwright'), { execFileSync } = require('child_process');
const E = require('./lib/engine-server');
const D = pw.devices, args = process.argv.slice(2), want = (x) => !args.length || args.includes(x);
const FULL = '/assets/vendor/ort/ort-wasm-simd-threaded.wasm';
const line = (...a) => console.log(a.join(' | '));
const ps = (cmd) => execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' });
/* Memory of this run's browser processes only: those started by this Node process. MB: [renderers' peak, renderers now, browser's peak, browser's now]. */
function mem() {
  const out = ps(`$a = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine; $want = @(${process.pid}); $n = 0; while ($n -ne $want.Count) { $n = $want.Count; $want = @($want + @($a | Where-Object { $want -contains $_.ParentProcessId } | ForEach-Object { $_.ProcessId }) | Select-Object -Unique) }; $a | Where-Object { ($want -contains $_.ProcessId) -and ($_.CommandLine -match 'chrom|edge') } | ForEach-Object { $p = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue; if ($p) { $t = if ($_.CommandLine -match '--type=([\\w-]+)') { $Matches[1] } else { 'browser' }; "$t $($p.PeakPagedMemorySize64) $($p.PrivateMemorySize64)" } }`);
  const r = { renderer: [0, 0], browser: [0, 0] };
  out.split(/\r?\n/).forEach((l) => { const m = /^(\S+) (\d+) (\d+)/.exec(l.trim()); if (m && r[m[1]]) { r[m[1]][0] = Math.max(r[m[1]][0], +m[2] / 1048576); r[m[1]][1] = Math.max(r[m[1]][1], +m[3] / 1048576); } });
  return r;
}
async function page(b, s, opts, slow) {
  const ctx = await b.newContext(Object.assign({ serviceWorkers: 'block' }, opts || {}));
  await ctx.route(/huggingface\.co|agents\.justedit\.io/, (r) => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('crash', () => p.errs.push('CRASH'));
  await p.goto(s.base + '/__blank');
  if (slow) { const c = await ctx.newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: slow }); }
  return p;
}
const load = (p, f, has) => p.evaluate(([u, k]) => window.LE && LE[k] ? 0 : new Promise((ok, no) => { const t = document.createElement('script'); t.src = '/assets/js/' + u; t.onload = ok; t.onerror = no; document.head.appendChild(t); }), [f, has]);
async function upscale(p) {
  await load(p, 'le-upscale.js', 'upscale');
  return p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); for (let i = 0; i < 12; i++) { x.fillStyle = 'hsl(' + i * 30 + ',60%,50%)'; x.fillRect(i * 8, 0, 8, 96); } const r = await LE.upscale.run(c, { factor: 2, method: 'ai' }); return { w: (r.canvas || r).width, ep: r.ep || (r.report && r.report.ep) || '' }; });
}
/* WebKit on Windows has no OffscreenCanvas in workers, so a cut-out cannot finish there: load, check, start the engine and run the model, in a worker and in the page. */
const ENGINE_ONLY = `
  const t0 = performance.now(); const how = await LEAiEngine.ready(full);
  const ort = (self.ort); ort.env.wasm.wasmPaths = { mjs: base + 'ort-wasm-simd-threaded.module.js', wasm: full }; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
  const u = new Uint8Array(await (await fetch(new URL('/assets/models/u2netp.onnx', base))).arrayBuffer());
  const s = await ort.InferenceSession.create(u, { executionProviders: ['wasm'] }); const f = {}; f[s.inputNames[0]] = new ort.Tensor('float32', new Float32Array(3 * 320 * 320).fill(0.2), [1, 3, 320, 320]);
  const o = await s.run(f); let sum = 0; const d = o[s.outputNames[0]].data; for (let i = 0; i < d.length; i += 97) sum += d[i];
  return { how: how, sum: Math.round(sum * 1000), ms: Math.round(performance.now() - t0) };`;
async function engineOnly(p, inWorker) {
  return p.evaluate(async ([body, inW]) => {
    const base = location.origin + '/assets/vendor/ort/', full = base + 'ort-wasm-simd-threaded.wasm';
    if (inW) {
      const src = `importScripts('${location.origin}/assets/js/le-ai-engine.js', '${base}ort.wasm.min.js'); const base='${base}', full='${full}'; (async () => { ${body} })().then((r) => postMessage({ done: r }), (e) => postMessage({ done: { error: String(e && e.message || e) } }));`;
      return new Promise((ok) => { const w = new Worker(URL.createObjectURL(new Blob([src]))); w.onmessage = (e) => { if (e.data.done) ok(e.data.done); }; w.onerror = (e) => ok({ error: e.message }); });
    }
    for (const u of ['/assets/js/le-ai-engine.js', '/assets/vendor/ort/ort.wasm.min.js']) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = u; t.onload = ok; t.onerror = no; document.head.appendChild(t); });
    return new Function('base', 'full', 'return (async () => {' + body + '})()')(base, full).catch((e) => ({ error: String(e && e.message || e) }));
  }, [ENGINE_ONLY, inWorker]);
}
const FAULTS = [['good', {}], ['no header', { copy: 'no-header' }], ['cut short', { copy: 'truncated' }], ['damaged', { copy: 'corrupt' }], ['404', { copy: '404' }], ['500', { copy: '500' }], ['stalled', { copy: 'stall' }]];

async function matrix(s) {
  const runs = [
    ['Chromium desktop', () => pw.chromium.launch(), {}], ['Chromium, Pixel 7', () => pw.chromium.launch(), D['Pixel 7']], ['Chromium, Galaxy S9+', () => pw.chromium.launch(), D['Galaxy S9+']],
    ['Chromium, 360x640 small Android', () => pw.chromium.launch(), Object.assign({}, D['Galaxy S5'])], ['Chromium, Pixel 5, processor 6x slower', () => pw.chromium.launch(), D['Pixel 5'], 6],
    ['Chrome (installed)', () => pw.chromium.launch({ channel: 'chrome' }), {}], ['Edge (installed)', () => pw.chromium.launch({ channel: 'msedge' }), {}], ['Chrome, Galaxy Tab S4', () => pw.chromium.launch({ channel: 'chrome' }), D['Galaxy Tab S4']]
  ];
  for (const [name, go, opts, slow] of runs) {
    let b;
    try { b = await go(); } catch (e) { line(name, 'not here: ' + e.message.split('\n')[0]); continue; }
    let sum = 0;
    for (const [fname, fault] of FAULTS) {
      s.reset(fault);
      try {
        const p = await page(b, s, opts, slow), r = await E.cut(p, s.base);
        if (fname === 'good') sum = r.sum;
        line(name + ' ' + b.version(), fname, r.sum === sum ? 'cut-out same' : 'CUT-OUT DIFFERS', 'copies ' + s.copies(), 'full ' + s.fulls(), r.ms + ' ms', p.errs.join(';') || 'no errors');
        if (fname === 'good' && process.env.LE_MODELS_FROM) { s.reset({}); const u = await upscale(p).catch((e) => ({ err: e.message })); line(name, 'Upscale AI after it', JSON.stringify(u), 'copies ' + s.copies(), 'full ' + s.fulls()); }
        await p.context().close();
      } catch (e) { line(name, fname, 'FAILED ' + e.message.split('\n')[0]); }
    }
    await b.close();
  }
}
async function webkit(s) {
  const wk = [['WebKit desktop', {}], ['WebKit iPhone 13', D['iPhone 13']], ['WebKit iPhone SE', D['iPhone SE']], ['WebKit iPad Pro 11', D['iPad Pro 11']]];
  const b = await pw.webkit.launch();
  let wsum = 0;
  for (const [name, opts] of wk.filter((x) => !process.env.ONLY || new RegExp(process.env.ONLY).test(x[0]))) for (const [fname, fault] of FAULTS) for (const inW of [true, false]) {
    if (!inW && !/good|damaged|no header/.test(fname)) continue;
    s.reset(fault);
    try {
      const p = await page(b, s, opts), r = await engineOnly(p, inW);
      if (fname === 'good' && !wsum) wsum = r.sum;
      const k = await p.evaluate(async (u) => { try { const x = await (await caches.open('le-models-v1')).match(u); return x ? (await x.blob()).size : 0; } catch (e) { return 'none: ' + e.message; } }, FULL);
      line(name + ' ' + b.version(), inW ? 'worker' : 'page', fname, r.error ? 'FAILED ' + r.error : r.sum === wsum ? 'model ran, same answer' : 'DIFFERS', r.how, 'copies ' + s.copies(), 'full ' + s.fulls(), 'kept ' + k, r.ms + ' ms', p.errs.join(';') || 'no errors');
      await p.context().close();
    } catch (e) { line(name, fname, 'FAILED ' + e.message.split('\n')[0]); }
  }
  await b.close();
}
async function memory(s) {
  for (const [name, fault, again] of [['full file (as before)', { switch: 'off' }, 0], ['compressed copy', {}, 0], ['full file, 2nd visit', { switch: 'off' }, 1], ['compressed copy, 2nd visit', {}, 1], ['damaged copy, then full', { copy: 'corrupt' }, 0], ['copy held in memory (no storage)', { prelude: "Cache.prototype.put=function(){return Promise.reject(new DOMException('full','QuotaExceededError'))}" }, 0]]) {
    const all = [];
    for (let i = 0; i < 5; i++) {
      const dir = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'je-mem-'));
      const run = async (measure) => {
        const ctx = await pw.chromium.launchPersistentContext(dir, Object.assign({}, D['Pixel 5'], { serviceWorkers: 'block' }));
        const p = await ctx.newPage(); await p.goto(s.base + '/__blank');
        await E.cut(p, s.base);
        const m = measure ? mem() : null;
        await ctx.close();
        return m;
      };
      s.reset(fault);
      if (again) await run(false);
      const m = await run(true);
      all.push([m.renderer[0], m.renderer[1], m.browser[0]]);
      require('fs').rmSync(dir, { recursive: true, force: true });
    }
    const med = (k) => Math.round(all.map((x) => x[k]).sort((a, c) => a - c)[2]);
    line('memory', name, 'tab peak ' + med(0) + ' MB', 'tab after ' + med(1) + ' MB', 'browser peak ' + med(2) + ' MB', 'peaks ' + all.map((x) => Math.round(x[0])).join(','));
  }
}
async function twenty(s) {
  for (const [name, go, opts, slow] of [['Pixel 5, 6x slower', () => pw.chromium.launch(), D['Pixel 5'], 6], ['Chrome installed, Galaxy S9+', () => pw.chromium.launch({ channel: 'chrome' }), D['Galaxy S9+'], 0]]) {
    const b = await go(); s.reset({});
    const p = await page(b, s, opts, slow), sums = new Set(), now = [];
    for (let i = 1; i <= 20; i++) {
      /* each time the engine is downloaded again and started from nothing */
      await p.evaluate(async () => { if (window.LE && LE.bgRemove) LE.bgRemove.unload(); for (const k of await caches.keys()) { const c = await caches.open(k); for (const q of await c.keys()) if (/\.wasm/.test(q.url)) await c.delete(q); } });
      const r = await E.cut(p, s.base); sums.add(r.sum);
      if (i % 4 === 0 || i === 1) now.push(i + ': ' + Math.round(mem().renderer[1]));
    }
    await p.evaluate(() => LE.bgRemove.unload()); await p.waitForTimeout(3000);
    line('20 in a row', name, 'answers ' + sums.size, 'copies ' + s.copies(), 'full ' + s.fulls(), 'tab MB ' + now.join(', '), 'after leaving ' + Math.round(mem().renderer[1]), p.errs.join(';') || 'no crash');
    await b.close();
  }
}
async function gpu(s) {
  for (const channel of ['chrome', 'msedge']) for (const [fname, fault] of FAULTS) {
    const b = await pw.chromium.launch({ channel, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU'], headless: process.env.HEADED ? false : true });
    s.reset(fault);
    try {
      const p = await page(b, s, {});
      const a = await p.evaluate(async () => { const x = navigator.gpu && await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); return x ? (x.info ? x.info.vendor + ' ' + x.info.architecture : 'yes') + (x.features.has('shader-f16') ? ' f16' : '') : null; });
      const u = await upscale(p); const c1 = s.copies(), f1 = s.fulls();
      const k = await p.evaluate(async () => { const r = await (await caches.open('le-models-v1')).match('/assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm'); return r ? (await r.blob()).size : 0; });
      let best = '';
      if (fname === 'good') { await load(p, 'le-bgremove.js', 'bgRemove'); await load(p, 'le-bgremove-pro.js', 'bgRemovePro'); s.reset(fault); best = await E.cut(p, s.base, 'birefnet-lite').then((r) => 'Best cut-out ' + r.ms + ' ms, covers ' + (r.cover || 0).toFixed(2), (e) => 'Best FAILED ' + e.message.slice(0, 160)); }
      line(channel + ' ' + b.version(), fname, 'card ' + a, 'upscale ' + JSON.stringify(u), 'copies ' + c1, 'full ' + f1, 'kept ' + k, best, p.errs.join(';') || 'no errors');
    } catch (e) { line(channel, fname, 'FAILED ' + e.message.split('\n')[0]); }
    await b.close();
  }
}
(async () => {
  const s = await E.start(+process.env.PORT || 0);
  if (want('matrix')) await matrix(s);
  if (want('webkit')) await webkit(s);
  if (want('gpu')) await gpu(s);
  if (want('memory')) await memory(s);
  if (want('twenty')) await twenty(s);
  s.close(); process.exit(0);
})();
