/* Upscale (Apps → Upscale, assets/js/le-upscale.js) and the "not available" checks that used to say AI features were missing.
 *  - Standard (Lanczos) and AI (Real-ESRGAN on WASM in headless Chromium) paths on a small image, 2× and 4×.
 *  - A copy without the model file says so and falls back to Standard; WebGPU is decided by asking for an adapter.
 *  - Recipes: "upscale-ai" now runs; LE.capabilities no longer reports the AI steps as unavailable.
 *  - The studio panel end to end (Standard, use in design, undo); the Background panel links to the AI remover.
 *  - Safe to send loads the compressor when it is asked for before the PDF Studio warmed it up.
 * The AI model is git-ignored (node scripts/fetch-models.js upscale). Without it, the AI case checks the fallback instead. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const HAVE_MODEL = fs.existsSync(path.join(ROOT, 'assets', 'models', 'upscale', 'realesr-general-x4v3.onnx'));

const MODEL_FILE = path.join(ROOT, 'assets', 'models', 'upscale', 'realesr-general-x4v3.onnx');
/* Hugging Face is the first source (docs/DEPLOY.md). Tests never reach it: it is served from the local copy (same bytes) or
   broken on purpose. hf: 'ok' | 'corrupt' | '404'; site: 'ok' | '404'. Counts the requests that reach each. */
async function routeModel(target, hf, site) {
  const seen = { hf: 0, site: 0 };
  await target.route('https://huggingface.co/**', (r) => {
    seen.hf++;
    if (hf === '404' || !HAVE_MODEL) return r.fulfill({ status: 404, body: 'no' });
    const b = fs.readFileSync(MODEL_FILE); if (hf === 'corrupt') b[1000] ^= 0xff;
    return r.fulfill({ status: 200, contentType: 'application/octet-stream', body: b, headers: { 'access-control-allow-origin': '*' } });
  });
  await target.route('**/assets/models/upscale/**', (r) => { seen.site++; return site === '404' ? r.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }) : r.continue(); });
  /* The backup copy (docs/DEPLOY.md 4h) is this site's second address: it answers as the site does, never the real network. */
  await target.route('https://agents.justedit.io/models/**', (r) => site === '404' ? r.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }) : r.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(MODEL_FILE), headers: { 'access-control-allow-origin': '*' } }));
  return seen;
}
async function lib(h, browser, base, opts) {
  const page = await h.open(browser, base, '/studio/', 'desktop', opts);
  page.seen = await routeModel(page, 'ok', 'ok');
  await page.waitForFunction(() => window.LE && LE.modules && window.LEStudio);
  await page.evaluate(() => LE.modules.need('upscalelib'));
  return page;
}
/* A small test picture (soft gradient and blocks) and a run of LE.upscale on it; returns sizes, timing and mean colours. */
function runOn(page, o) {
  return page.evaluate(async (o) => {
    const c = document.createElement('canvas'); c.width = o.w; c.height = o.h;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, o.w, o.h); g.addColorStop(0, '#d04020'); g.addColorStop(1, '#2050c0');
    x.fillStyle = g; x.fillRect(0, 0, o.w, o.h);
    x.fillStyle = '#f0e0a0'; x.fillRect(o.w / 4, o.h / 4, o.w / 2, o.h / 2);
    const mean = (cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } const n = d.length / 4; return s.map((v) => v / n); };
    const r = await LE.upscale.run(c, { factor: o.f, method: o.method });
    const a = mean(c), b = mean(r.canvas);
    return { w: r.canvas.width, h: r.canvas.height, method: r.method, ep: r.ep, note: r.note, diff: Math.max(...a.map((v, i) => Math.abs(v - b[i]))) };
  }, o);
}

module.exports = {
  'Standard method enlarges 2× and 4× and keeps the colours': async ({ browser, base, h }) => {
    const page = await lib(h, browser, base);
    for (const f of [2, 4]) {
      const r = await runOn(page, { w: 40, h: 30, f, method: 'classic' });
      h.assert.equal(r.w, 40 * f); h.assert.equal(r.h, 30 * f);
      h.assert.equal(r.method, 'classic');
      h.assert(r.diff < 4, f + '×: mean colour moved by ' + r.diff.toFixed(2));
    }
    h.assert.noErrors(page);
  },

  'AI method runs on the processor (WASM) at 2× and 4×, or says the model is missing': async ({ browser, base, h }) => {
    const page = await lib(h, browser, base);
    const st = await page.evaluate(() => LE.upscale.status());
    if (!HAVE_MODEL) {
      const r = await runOn(page, { w: 24, h: 16, f: 2, method: 'auto' });
      h.assert.equal(r.method, 'classic');
      h.assert(/could not be downloaded/.test(r.note), 'note: ' + r.note);
      return;
    }
    h.assert(st.ai === 'download' || st.ai === 'ready', 'status ' + JSON.stringify(st));
    h.assert.equal(st.source, 'Hugging Face');
    h.assert.equal(page.seen.hf, 0, 'nothing is requested from Hugging Face before the person starts');
    h.assert(st.downloadBytes > 4e6 || st.ai === 'ready', 'download size is shown: ' + st.downloadBytes);
    for (const f of [2, 4]) {
      const r = await runOn(page, { w: 24, h: 16, f, method: 'ai' });
      h.assert.equal(r.method, 'ai');
      h.assert.equal(r.w, 24 * f); h.assert.equal(r.h, 16 * f);
      h.assert(r.ep === 'wasm' || r.ep === 'webgpu', 'ep ' + r.ep);
      h.assert(r.diff < 10, f + '×: mean colour moved by ' + r.diff.toFixed(2));
    }
    /* Downloaded once, then from Cache Storage (offline). */
    h.assert.equal((await page.evaluate(() => LE.upscale.status())).ai, 'ready');
    h.assert(await page.evaluate(() => LE.upscale.isCached()), 'model kept in Cache Storage');
    h.assert.equal(page.seen.hf, 1, 'downloaded once, from Hugging Face');
    h.assert.equal(page.seen.site, 0, 'the fallback was not needed');
    h.assert.noErrors(page);
  },

  'model sources: Hugging Face first, this site on failure, a checksum mismatch is refused': async ({ browser, base, h }) => {
    if (!HAVE_MODEL) return;   /* needs the local copy to stand in for both sources */
    const one = async (hf, site) => {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      const seen = await routeModel(ctx, hf, site);
      const page = await ctx.newPage();
      page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
      await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LE && LE.modules);
      await page.evaluate(() => LE.modules.need('upscalelib'));
      const r = await page.evaluate(() => LE.upscale.prefetch().then(async (x) => {
        const c = await caches.open('le-models-v1'); const hit = await c.match(LE.upscale.model.url);
        return { ok: true, bytes: x.bytes, source: hit && hit.headers.get('x-le-source') };
      }, (e) => ({ ok: false, code: e.code, msg: e.message })));
      const auto = await runOn(page, { w: 16, h: 16, f: 2, method: 'auto' });
      await ctx.close();
      return { r, seen, auto, errors: page.errors };
    };
    const a = await one('corrupt', 'ok');
    h.assert(a.r.ok && a.r.source === 'site', 'corrupt Hugging Face file refused, site copy used: ' + JSON.stringify(a.r));
    h.assert.equal(a.r.bytes, 4866420);
    const b = await one('404', 'ok');
    h.assert(b.r.ok && b.r.source === 'site', 'Hugging Face down, site copy used: ' + JSON.stringify(b.r));
    const c = await one('corrupt', '404');
    h.assert(!c.r.ok && c.r.code === 'integrity', 'mismatch with no good source is refused: ' + JSON.stringify(c.r));
    h.assert(/checksum/.test(c.r.msg), c.r.msg);
    h.assert.equal(c.auto.method, 'classic');
    h.assert(/checksum/.test(c.auto.note), 'the standard method says why: ' + c.auto.note);
    const d = await one('404', '404');
    h.assert(!d.r.ok && d.r.code === 'missing', JSON.stringify(d.r));
    [a, b, c, d].forEach((x) => h.assert.equal(x.errors.length, 0, x.errors.join(' | ')));
  },

  'WebGPU is decided by asking for an adapter, not by the presence of navigator.gpu': async ({ browser, base, h }) => {
    const cases = [['no-gpu', 'wasm'], ['null-adapter', 'wasm'], ['adapter', 'webgpu']];
    for (const [mode, want] of cases) {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      await ctx.addInitScript((m) => {
        const gpu = m === 'no-gpu' ? undefined : { requestAdapter: () => Promise.resolve(m === 'adapter' ? { features: new Set(), limits: {} } : null) };
        Object.defineProperty(Navigator.prototype, 'gpu', { configurable: true, get: () => gpu });
      }, mode);
      const page = await ctx.newPage();
      await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LE && LE.modules);
      await page.evaluate(() => LE.modules.need('upscalelib'));
      const st = await page.evaluate(() => LE.upscale.status());
      h.assert.equal(st.ep, want, mode);
      await ctx.close();
    }
  },

  'recipes: the AI steps are no longer reported as unavailable, and upscale-ai runs': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await routeModel(page, 'ok', 'ok');
    await page.waitForFunction(() => window.LE && LE.capabilities && LE.applySteps);
    const r = await page.evaluate(async () => {
      const caps = { up: LE.capabilities.for('upscale-ai', 'desktop'), bg: LE.capabilities.for('background-ai', 'desktop') };
      const c = document.createElement('canvas'); c.width = 30; c.height = 20; c.getContext('2d').fillStyle = '#336699'; c.getContext('2d').fillRect(0, 0, 30, 20);
      const res = await LE.applySteps(c, [{ id: 's1', operation: 'upscale-ai', parameters: { factor: 2 } }]);
      const wf = JSON.parse(JSON.stringify(LE.recipes.builtins[0]));
      wf.steps = [{ id: 'a', label: 'Bigger', operation: 'upscale-ai', parameters: { factor: 4 } }];
      const v = LE.recipes.validate(wf);
      return { caps, w: res.canvas.width, h: res.canvas.height, notices: res.notices.map((n) => n.level + ': ' + n.message), validFactor: v.ok ? v.workflow.steps[0].parameters.factor : v.errors };
    });
    h.assert.equal(r.caps.up, 'full');
    h.assert.equal(r.caps.bg, 'full');
    h.assert.equal(r.w, 60); h.assert.equal(r.h, 40);
    h.assert(!r.notices.some((n) => /unavailable|isn.t available/.test(n)), 'notices: ' + r.notices.join(' | '));
    h.assert.equal(r.validFactor, 4);
    h.assert.noErrors(page);
  },

  'Apps → Upscale in the studio: Standard, use in design, undo': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await h.addPhoto(page, await h.makeJpeg(browser, base, 120, 80, 'upscale-ui.jpg'));
    const img = (await h.layers(page)).filter((l) => l.type === 'image').pop();
    await h.select(page, [img.id]);
    await h.openPanel(page, 'apps', { app: 'upscale' });
    await page.waitForSelector('.sxu-method[data-method="classic"]');
    const text = await page.evaluate(() => document.querySelector('#sx-panel-body').innerText);
    h.assert(!/isn.t available on this device/.test(text), 'old "not available" note is gone');
    h.assert(/120 × 80 px now/.test(text) && /240 × 160 px/.test(text), 'sizes shown: ' + text.slice(0, 200));
    await page.click('.sxu-method[data-method="classic"]');
    await page.waitForSelector('.sxu-method[data-method="classic"][aria-checked="true"]');
    await page.click('.sxu-go');
    await page.waitForSelector('.sxu-result', { timeout: 30000 });
    await page.click('.sxu-result .btn-gold');
    await page.waitForFunction((id) => { const c = window.LEStudio, l = c.L(id); return l && c.mem[l.src] && c.mem[l.src].canvas.width === 240; }, img.id, { timeout: 15000 });
    const after = await page.evaluate((id) => { const c = window.LEStudio, l = c.L(id); return { src: l.src, crop: l.crop, w: l.w, scale: c.S.exportOpts.scale }; }, img.id);
    h.assert(after.src !== img.src, 'new pixels');
    h.assert.equal(JSON.stringify(after.crop), JSON.stringify(img.crop));
    h.assert.equal(after.w, img.w);
    h.assert.equal(after.scale, 2);
    await page.evaluate(() => window.LEStudio.cmd('undo'));
    await page.waitForFunction(([id, src]) => window.LEStudio.L(id).src === src, [img.id, img.src]);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  },

  'Background panel offers the AI remover instead of saying it is not available': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await h.addPhoto(page);
    const img = (await h.layers(page)).filter((l) => l.type === 'image').pop();
    await h.select(page, [img.id]);
    await h.openPanel(page, 'background', { section: 'remove' });
    const text = await page.evaluate(() => document.querySelector('#sx-panel-body').innerText);
    h.assert(!/isn.t available on this device/.test(text), 'false "not available" note: ' + text);
    const b = page.locator('#sx-panel-body button', { hasText: 'Remove any background with AI' });
    await b.click();
    await page.waitForFunction(() => window.LEStudio.S.panel === 'cutout', null, { timeout: 15000 });
    h.assert.noErrors(page, [/404|Failed to load resource/]);
  },

  'Safe to send makes the file smaller even when asked before the PDF Studio warmed the compressor up': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
    await h.need(page, 'security');
    await page.evaluate(() => LE.pdf.ready());
    const r = await page.evaluate(async () => {
      const keep = LE.pdfBulk; const preloaded = !!keep;
      if (keep) delete LE.pdfBulk;   /* as before the idle warm-up: the module is not there yet */
      const M = LE.modules, need = M.need;
      if (keep) M.need = (id) => id === 'bulk' ? Promise.resolve().then(() => { LE.pdfBulk = keep; }) : need.call(M, id);
      const doc = await PDFLib.PDFDocument.create(); doc.addPage([200, 200]).drawText('hello', { x: 20, y: 100 });
      const out = await LE.pdfSecurity.safeToSend(await doc.save(), { compress: true });
      M.need = need;
      const st = (out.report.steps || []).filter((s) => s.id === 'compress')[0];
      return { preloaded, label: st && st.label, detail: st && st.detail, bulk: !!LE.pdfBulk };
    });
    h.assert(r.bulk, 'compressor loaded');
    h.assert(r.label !== 'Size left as it is', 'compress step: ' + JSON.stringify(r));
    h.assert.noErrors(page);
  }
};
