'use strict';
/* What the app says about size, memory, speed and support (owner's rule): sizes are the real files' sizes, a guess about a
 * device never says or implies that something will not work, and a browser feature that really is missing is explained. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const cases = {};
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
/* Words a guess may never use. */
const CLAIM = /won.t work|will not work|may not (work|run|have)|not enough memory|out of memory|GB of memory|MB of memory|memory while|of RAM|too much for this|needs a more powerful|\b700 MB/i;
const SIZES = {};
JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/models.json'), 'utf8')).models.forEach((m) => { SIZES[m.id] = m.bytes; });

async function page2GB(browser, base, h, url, o) {
  o = o || {};
  const V = h.VIEWPORTS.phone;
  const ctx = await browser.newContext({ viewport: { width: V.width, height: V.height }, isMobile: true, hasTouch: true, serviceWorkers: 'block', userAgent: PHONE });
  await ctx.addInitScript((x) => {
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => 2 });
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get: () => 2 });
    if (x.gpu) Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => ({ features: new Set(['shader-f16']), limits: { maxStorageBufferBindingSize: 1 << 30, maxBufferSize: 1 << 30 } }) } });
    if (x.noWasm) { try { delete window.WebAssembly; } catch (e) { /* fall through */ } Object.defineProperty(window, 'WebAssembly', { value: undefined, configurable: true }); }
  }, o);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route('https://huggingface.co/**', (r) => r.abort());
  await page.goto(base + url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.LE && LE.support);
  return page;
}
async function photo(page) {
  await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.newFromPhoto);
  await page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/collage/people-07.jpg')).blob();
    await LEStudio.newFromPhoto(new File([b], 'a.jpg', { type: 'image/jpeg' }));
    LEStudio.scene.select([LEStudio.scene.layers().find((l) => l.type === 'image').id]);
  });
}

cases['Quick on a 2 GB phone: no memory claim, no question, the real size, and it runs'] = async ({ browser, base, h }) => {
  const page = await page2GB(browser, base, h, '/studio/');
  await h.need(page, ['cutout']);
  await photo(page);
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-go');
  await page.evaluate(() => { document.querySelector('.sxc-other').open = true; });
  await page.waitForSelector('.sxc-opt[data-model="u2netp"]', { timeout: 20000 });
  const r = await page.evaluate(() => ({ quick: document.querySelector('.sxc-opt[data-model="u2netp"]').textContent, all: document.querySelector('.sxc-models').textContent,
    warn: document.querySelectorAll('.sxc-verdict.is-warn, .sxc-verdict.is-err').length, rec: LEStudioCutout.state().recommended }));
  h.assert(!CLAIM.test(r.all), 'a memory claim: ' + r.all);
  h.assert(!/Experimental/.test(r.quick), 'Quick is small: ' + r.quick);
  h.assert(/about 6 MB\)/.test(r.quick) && /4\.6 MB \(4,574,861 bytes\), once/.test(r.quick), 'Quick sizes: ' + r.quick);
  h.assert.equal(r.warn, 0, 'no alarming colour');
  h.assert.equal(r.rec, 'u2netp', 'nothing heavy is picked on its own');
  const s = await page.evaluate(() => LE.bgRemove.support('u2netp'));
  h.assert.equal(s.status, 'ok', JSON.stringify(s.reasons));
  const out = await page.evaluate(() => LEStudioCutout.run(null, { model: 'u2netp', quiet: true, download: true }).then((x) => ({ ok: !!(x && x.asset), sheet: !!document.querySelector('dialog.ls-gate'), err: LEStudioCutout.state().error })));
  h.assert(out.ok && !out.sheet, 'the cut-out ran: ' + JSON.stringify(out));
  h.assert(!page.errors.length, page.errors.join(' | '));
};

cases['a heavier option on a 2 GB phone is experimental, never blocked, and the gate asks nothing'] = async ({ browser, base, h }) => {
  const page = await page2GB(browser, base, h, '/studio/', { gpu: true });
  await h.need(page, ['inpaintlib', 'enhancelib']).catch(() => {});
  const r = await page.evaluate(async () => {
    const need = (f, k) => (LE[k] ? Promise.resolve() : LE.lazy(new URL('../assets/js/' + f, location.href).href));
    await need('le-bgremove.js', 'bgRemove'); await need('le-upscale.js', 'upscale'); await need('le-inpaint.js', 'inpaint'); await need('le-enhance.js', 'enhance'); await need('le-maps.js', 'maps');
    const sup = LE.support.check, out = {};
    out.detail = await LE.bgRemove.support('u2net-int8');
    out.ran = await LE.bgRemove.gate('u2net-int8', { run: () => 'ran' });
    out.sheet = !!document.querySelector('dialog.ls-gate');
    out.inpaint = (await LE.inpaint.status()).best; out.enhance = (await LE.enhance.status()).best;
    out.depth = await LE.maps.support('depth');
    out.reasons = LE.support.checkAll().map((x) => x.label + ' ' + x.reasons.join(' ') + ' ' + ((x.def || {}).note || '')).join('\n');
    LE.support = null;
    out.bare = await LE.bgRemove.support('u2net-int8'); out.bareQuick = await LE.bgRemove.support('u2netp'); out.bareDepth = await LE.maps.support('depth');
    return out;
  });
  h.assert(r.detail.experimental && r.detail.canForce && /^Experimental\. It may be slower on this phone\.$/.test(r.detail.reasons.join(' ')), JSON.stringify(r.detail.reasons));
  h.assert(r.ran === 'ran' && !r.sheet, 'runs without a question');
  h.assert(r.inpaint.state === 'download' && r.inpaint.experimental && r.enhance.state === 'download' && r.enhance.experimental, 'Best is offered: ' + JSON.stringify([r.inpaint, r.enhance]));
  [r.reasons, r.bare.reasons.join(' '), r.bareDepth.reasons.join(' '), r.depth.reasons.join(' ')].forEach((t) => h.assert(!CLAIM.test(t), 'a claim: ' + (CLAIM.exec(t) || [])[0] + ' in ' + t.slice(0, 400)));
  h.assert(r.bare.experimental && r.bareQuick.status === 'ok', 'without the shared check: ' + JSON.stringify([r.bare, r.bareQuick]));
  h.assert(!page.errors.length, page.errors.join(' | '));
};

cases['a browser feature that really is missing is explained, and does not run'] = async ({ browser, base, h }) => {
  const page = await page2GB(browser, base, h, '/about/', { noWasm: true });
  await page.addScriptTag({ url: base + '/assets/js/le-bgremove.js' });
  const r = await page.evaluate(async () => {
    const s = await LE.bgRemove.support('u2netp');
    let ran = false; LE.bgRemove.gate('u2netp', { run: () => { ran = true; } });
    await new Promise((x) => setTimeout(x, 400));
    const d = document.querySelector('dialog.ls-gate');
    return { s, ran, sheet: d && d.textContent, again: !!(d && d.querySelector('[data-ls-run]')) };
  });
  h.assert(r.s.status === 'unsupported' && !r.s.canForce && r.s.reasons.length, JSON.stringify(r.s.reasons));
  h.assert(!r.ran && r.sheet && /cannot run|too old/.test(r.sheet) && !r.again, 'explained: ' + JSON.stringify(r));
  /* It failed here: that is known, so it may be said. */
  const f = await page.evaluate(() => { LE.support.define({ id: 't.f', name: 'F', needs: ['canvas-2d'] }); LE.support.reportFailure('t.f', new Error('out of memory')); return LE.support.check('t.f'); });
  h.assert(f.label === 'Didn\u2019t finish last time' && f.failed && f.status === 'ok' && !f.experimental, JSON.stringify(f));
};

cases['a person without a graphics card is told which fact stops Best'] = async ({ browser, base, h }) => {
  const page = await page2GB(browser, base, h, '/about/');
  await page.addScriptTag({ url: base + '/assets/js/le-inpaint.js' });
  const r = await page.evaluate(async () => {
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined });
    return (await LE.inpaint.status()).best;
  });
  h.assert(r.state === 'unsupported' && /cannot use the graphics card/.test(r.why), JSON.stringify(r));
};

cases['the device check on a 2 GB phone: experimental in a calm colour, sizes once, no memory needs'] = async ({ browser, base, h }) => {
  const page = await page2GB(browser, base, h, '/device-check/');
  await page.waitForSelector('.ls-row');
  const r = await page.evaluate(() => ({ text: document.querySelector('[data-le-device-check]').innerText, pills: [...document.querySelectorAll('.ls-pill')].filter((p) => p.textContent === 'Experimental').map((p) => p.className),
    bg: document.querySelector('[data-feature="ai.background-remover"]').innerText }));
  h.assert(!CLAIM.test(r.text) && !/Uses about/.test(r.text), 'claims: ' + (CLAIM.exec(r.text) || [])[0]);
  h.assert(r.pills.length && r.pills.every((c) => /ls-unknown/.test(c) && !/ls-limited/.test(c)), 'pills: ' + r.pills.join(' | '));
  h.assert(/Downloads about 5 MB once, plus the AI engine \(about 2 MB once/.test(r.bg), r.bg);
  const t = await page.evaluate(() => LE.support.reportText());
  h.assert(/\[experimental\]/.test(t) && /experimental, /.test(t), 'the copied report says it too');
};

cases['sizes shown equal the real files: models.json, the engine files and the code agree'] = async ({ browser, base, h }) => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size;
  /* The engine downloads as its compressed copy (assets/js/le-ai-engine.js). */
  const E = require('../assets/js/le-ai-engine.js').FILES, copy = (k) => size(E[k].copy);
  const wasm = copy('assets/vendor/ort/ort-wasm-simd-threaded.wasm'), gpu = copy('assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm');
  const js = (f) => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8');
  ['le-bgremove.js', 'le-upscale.js', 'le-inpaint.js', 'le-maps.js', 'le-ocr-paddle.js', 'le-pdf-ocr.js', 'le-studio-cutout.js', 'le-studio-ai.js'].forEach((f) => h.assert(js(f).indexOf(String(wasm)) > 0, f + ' has the engine size ' + wasm));
  ['le-bgremove.js', 'le-upscale.js', 'le-inpaint.js', 'le-enhance.js', 'le-ocr-paddle.js', 'le-pdf-ocr.js', 'le-studio-cutout.js', 'le-studio-ai.js'].forEach((f) => h.assert(js(f).indexOf(String(gpu)) > 0, f + ' has the graphics engine size ' + gpu));
  const page = await h.open(browser, base, '/about/', 'desktop');
  for (const f of ['le-bgremove.js', 'le-bgremove-pro.js', 'le-upscale.js', 'le-inpaint.js', 'le-enhance.js', 'le-maps.js', 'le-pdf-ocr.js']) await page.addScriptTag({ url: base + '/assets/js/' + f });
  await page.waitForFunction(() => window.LE && LE.support && LE.bgRemove && LE.maps);
  const r = await page.evaluate(async () => {
    return { bg: LE.bgRemove.models().map((m) => [m.id, m.bytes, m.downloadMB]), defs: LE.support.features().filter((d) => d.downloadMB).map((d) => [d.id, d.downloadMB, d.note]) };
  });
  const key = { 'birefnet-lite': 'birefnet-lite-1024-fp16', birefnet: 'birefnet-1024-fp16', ben2: 'ben2-1024-fp16' };
  r.bg.forEach(([id, b, mb]) => { const want = SIZES[key[id] || id]; h.assert(b === want && mb === Math.round(want / 1e6), id + ': ' + b + ' / ' + mb + ' MB, file ' + want); });
  const sum = (...ids) => Math.round(ids.reduce((a, i) => a + SIZES[i], 0) / 1e6);
  const want = { 'studio.upscale-ai': sum('realesr-general-x4v3'), 'studio.enhance': sum('realesr-general-x4v3'), 'studio.enhance-best': sum('realesrgan-x4plus'), 'studio.object-remover': sum('migan-512'), 'studio.object-remover-best': sum('lama-512'),
    'maps.depth': sum('depth_anything_v2_small_q4'), 'maps.face': sum('face_detector', 'face_landmarks', 'face_blendshapes'), 'maps.faceparts': sum('selfie_multiclass'),
    'ocr.paddle-small': sum('ppocr6-small-det', 'ppocr6-small-rec', 'ppocr6-small-rec-dict'), 'ocr.paddle-medium': sum('ppocr6-medium-det', 'ppocr6-medium-rec', 'ppocr6-medium-rec-dict') };
  const got = Object.fromEntries(r.defs.map((d) => [d[0], d[1]]));
  Object.keys(want).forEach((id) => h.assert.equal(got[id], want[id], id));
};

cases['no info text, help guide or module claims a feature will fail on a guess'] = async ({ h }) => {
  const walk = (d, ext, out) => { fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name); if (e.isDirectory()) { if (!/vendor|i18n|img$/.test(e.name)) walk(p, ext, out); } else if (p.endsWith(ext)) out.push(p); }); return out; };
  const strings = (o, out) => { for (const k in o) { if (typeof o[k] === 'string') out.push(o[k]); else if (o[k] && typeof o[k] === 'object') strings(o[k], out); } return out; };
  const bad = [];
  walk(path.join(ROOT, 'assets/data/help'), '.json', []).concat(walk(path.join(ROOT, 'scripts/help/content'), '.json', [])).forEach((f) => {
    strings(JSON.parse(fs.readFileSync(f, 'utf8')), []).forEach((s) => { if (CLAIM.test(s) && !/\bcode fails\b/i.test(s)) bad.push(path.basename(f) + ': ' + s.slice(0, 120)); });
  });
  /* No code reads the browser's memory number into a sentence or a refusal. */
  walk(path.join(ROOT, 'assets/js'), '.js', []).forEach((f) => {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/deviceMemory|memoryMB|memoryGB/.test(l) && /reasons\.push\([^)]*(mem|memory)|return (\{ ok: false|'This device)/i.test(l)) bad.push(path.basename(f) + ':' + (i + 1)); });
  });
  h.assert(!bad.length, bad.join('\n'));
};

module.exports = cases;
