/* Photo enhancer (Apps → Enhance photo, assets/js/le-studio-enhance.js on the shared workspace le-studio-bench.js; engine le-enhance.js,
 * pure functions le-enhance-core.js, AI worker le-upscale-worker.js).
 *  - le-enhance-core.js in Node: analyse() finds dark, washed out, grainy, soft and small pictures and nothing in a clean sharp one;
 *    light() keeps see-through pixels, strength 0 is a no-op, a dark picture gets brighter, grey stays grey; align() and invert() round-trip.
 *  - The editor: nothing downloads before Enhance; cmd 'enhancePhoto' and ?tool=photo-enhancer; labels, no em dash, privacy line, no sideways scroll.
 *  - Findings, the light slider (no download), sizes that are too big, Best unavailable without WebGPU, Stop, Use photo (one undo step),
 *    transparency.
 *  - With the 4.9 MB model (assets/models/upscale/realesr-general-x4v3.onnx, git-ignored) the cases that need it run it for real:
 *    a result of the right size at 1x and 2x, strengths changed afterwards without a second run, the upscale worker's tiling.
 *    They print "skip" when it is missing. */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const ROOT = path.resolve(__dirname, '..');
const MODEL_FILE = path.join(ROOT, 'assets', 'models', 'upscale', 'realesr-general-x4v3.onnx');
const HAVE_MODEL = fs.existsSync(MODEL_FILE);
const MODEL_HOSTS = /huggingface\.co|agents\.justedit\.io|\/assets\/models\//;
const skip = (why) => console.log('       skip: ' + why);

const Core = require(path.join(ROOT, 'assets', 'js', 'le-enhance-core.js'));

/* ================================================================ synthetic pictures for the Node cases */
function rng(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
function pic(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = (y * w + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = c[3] == null ? 255 : c[3]; }
  return { data, width: w, height: h };
}
const PAL = [[220, 40, 40], [40, 160, 60], [40, 80, 220], [240, 220, 60], [250, 250, 250], [20, 20, 30], [200, 120, 40], [120, 60, 160]];
/* Hard-edged coloured rectangles at many sizes: sharp, colourful, no grain, nothing to fix. */
function scene(w, h, seed) {
  const r = rng(seed || 7), rects = [];
  for (let i = 0; i < 500; i++) { const s = [6, 12, 24, 48, 96, 200][i % 6]; rects.push([Math.floor(r() * w), Math.floor(r() * h), Math.floor(s * (0.5 + r())), Math.floor(s * (0.5 + r())), PAL[Math.floor(r() * PAL.length)]]); }
  return pic(w, h, (x, y) => { let c = [128, 128, 128]; for (const q of rects) if (x >= q[0] && x < q[0] + q[2] && y >= q[1] && y < q[1] + q[3]) c = q[4]; return c; });
}
function boxBlur(p, r, passes) {
  const w = p.width, h = p.height; let src = p.data;
  for (let k = 0; k < passes; k++) {
    const mid = new Uint8ClampedArray(src.length), out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, b = 0, c = 0, n = 0; for (let d = -r; d <= r; d++) { const i = (y * w + Math.min(w - 1, Math.max(0, x + d))) * 4; a += src[i]; b += src[i + 1]; c += src[i + 2]; n++; } const o = (y * w + x) * 4; mid[o] = a / n; mid[o + 1] = b / n; mid[o + 2] = c / n; mid[o + 3] = 255; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, b = 0, c = 0, n = 0; for (let d = -r; d <= r; d++) { const i = (Math.min(h - 1, Math.max(0, y + d)) * w + x) * 4; a += mid[i]; b += mid[i + 1]; c += mid[i + 2]; n++; } const o = (y * w + x) * 4; out[o] = a / n; out[o + 1] = b / n; out[o + 2] = c / n; out[o + 3] = 255; }
    src = out;
  }
  return { data: src, width: w, height: h };
}
const copy = (p) => ({ data: new Uint8ClampedArray(p.data), width: p.width, height: p.height });
const ids = (rep) => rep.found.map((f) => f.id);
const W = 960, H = 720, SHARP = scene(W, H);
const mean = (p, ch) => { let s = 0; for (let i = ch || 0; i < p.data.length; i += 4) s += p.data[i]; return s / (p.data.length / 4); };

/* ================================================================ browser helpers */
async function makeFile(browser, base, name, w, hgt, draw, type) {   /* a picture drawn by `draw(ctx, w, h)` (source text), written to the temp folder */
  const ctx = await browser.newContext();
  try {
    const pg = await ctx.newPage();
    await pg.goto(base + '/404.html');
    const b64 = await pg.evaluate(async ([W2, H2, src, t]) => {
      const c = document.createElement('canvas'); c.width = W2; c.height = H2;
      (new Function('x', 'w', 'h', src))(c.getContext('2d'), W2, H2);
      const blob = await new Promise((r) => c.toBlob(r, t, 0.92));
      const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192)); return btoa(s);
    }, [w, hgt, draw, type || 'image/png']);
    const file = path.join(os.tmpdir(), name);
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    return file;
  } finally { await ctx.close(); }
}
/* Dark coloured blocks, no grain: "Dark". */
const DARK = "x.fillStyle='#161a22';x.fillRect(0,0,w,h);for(let i=0;i<260;i++){x.fillStyle='hsl('+(i*47%360)+',60%,'+(10+i%14)+'%)';x.fillRect((i*97)%w,(i*53)%h,w/12+(i%7)*18,h/12+(i%5)*22);}";
/* A bright, colourful photo with a see-through corner. */
const CORNER = "for(let i=0;i<260;i++){x.fillStyle='hsl('+(i*47%360)+',70%,'+(35+i%40)+'%)';x.fillRect((i*97)%w,(i*53)%h,w/8+(i%7)*14,h/8+(i%5)*16);}x.clearRect(0,0,w*0.25,h*0.25);";
/* Many hard edges: nothing to find in it. */
const CLEAN = "const P=['#dc2828','#28a03c','#2850dc','#f0dc3c','#fafafa','#14141e','#c87828','#783ca0'];let s=7;const r=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};x.fillStyle='#808080';x.fillRect(0,0,w,h);for(let i=0;i<500;i++){const q=[6,12,24,48,96,200][i%6];x.fillStyle=P[Math.floor(r()*P.length)];x.fillRect(Math.floor(r()*w),Math.floor(r()*h),Math.floor(q*(0.5+r())),Math.floor(q*(0.5+r())));}";

/* Every request that goes to a model address, from now on. */
function watchModels(page) {
  const hits = [];
  page.context().on('request', (r) => { if (MODEL_HOSTS.test(r.url())) hits.push(r.url()); });
  page.modelHits = hits;
  return hits;
}
const loadedModels = (page) => page.evaluate((src) => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => new RegExp(src).test(n)), MODEL_HOSTS.source);
/* Hugging Face and the backup address answer with the local model; the real network is never reached. */
async function serveModel(page) {
  const seen = { hf: 0 };
  await page.context().route('https://huggingface.co/**', (r) => {
    seen.hf++;
    if (!HAVE_MODEL || !/x4v3|general/.test(r.request().url())) return r.fulfill({ status: 404, body: 'no' });
    return r.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(MODEL_FILE), headers: { 'access-control-allow-origin': '*' } });
  });
  await page.context().route('https://agents.justedit.io/**', (r) => r.fulfill({ status: 404, body: 'no' }));
  return seen;
}
/* Answers "ready" for the quick tier and "no graphics card" for Best, so a run goes straight to the (replaced) cleaner. */
async function mockReady(page) {
  await page.evaluate(() => LE.modules.need('enhancelib'));
  await page.evaluate(() => {
    LE.enhance.status = () => Promise.resolve({
      quick: { state: 'ready', why: '', downloadBytes: 0 },
      best: { state: 'unsupported', why: 'This device has no graphics card the browser can use.', downloadBytes: 0 },
      faces: { state: 'unsupported', why: 'This device has no graphics card the browser can use.', downloadBytes: 0 }
    });
  });
}
/* The studio with one photo (a file), selected, and the editor open. */
async function openEditor(browser, base, h, vp, file, opts) {
  opts = opts || {};
  const page = await h.openPhotoDesign(browser, base, vp || 'desktop', file);
  watchModels(page);
  if (opts.model) page.seen = await serveModel(page);
  if (opts.ready) await mockReady(page);
  const id = (await h.layers(page))[0].id;
  await h.select(page, [id]);
  await page.evaluate(() => window.LEStudio.cmd('enhancePhoto'));
  await page.waitForFunction(() => window.LEStudioEnhance && window.LEStudioEnhance.state().open, null, { timeout: 20000 });
  await page.waitForFunction(() => window.LEStudioEnhance.state().status, null, { timeout: 15000 });
  page.layerId = id;
  return page;
}
const state = (page) => page.evaluate(() => window.LEStudioEnhance.state());
/* Mean brightness of what is shown/produced right now, and whether it equals the photo in the design. */
const shown = (page) => page.evaluate(async () => {
  const c = await LEStudioEnhance.result(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return { w: c.width, h: c.height, lum: s / (d.length / 4) };
});
const sameAsPhoto = (page) => page.evaluate(async () => {
  const c = await LEStudioEnhance.result(), o = LEStudio.mem[LEStudio.scene.layers()[0].src].canvas;
  if (c.width !== o.width || c.height !== o.height) return { same: false, w: c.width, h: c.height, diff: -1 };
  const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, b = o.getContext('2d').getImageData(0, 0, o.width, o.height).data; let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return { same: n === 0, w: c.width, h: c.height, diff: n };
});

/* ================================================================ the cases */
module.exports = {
  /* ---------------------------------------------------------------- le-enhance-core.js in Node */
  'core analyse: a dark picture is found dark': async ({ h }) => {
    const dark = pic(W, H, (x, y) => { const i = (y * W + x) * 4; return [SHARP.data[i] * 0.12, SHARP.data[i + 1] * 0.12, SHARP.data[i + 2] * 0.12]; });
    const r = Core.analyse(dark);
    h.assert(ids(r).includes('dark'), 'found: ' + ids(r));
    h.assert(r.suggest.light >= 70, 'it suggests a strong light fix: ' + r.suggest.light);
  },
  'core analyse: a washed out picture is found flat': async ({ h }) => {
    const wash = pic(W, H, (x, y) => { const i = (y * W + x) * 4, g = (SHARP.data[i] + SHARP.data[i + 1] + SHARP.data[i + 2]) / 3, v = 140 + g * 0.35; return [v, v, v]; });
    const r = Core.analyse(wash);
    h.assert(ids(r).includes('flat'), 'found: ' + ids(r) + ' tone ' + JSON.stringify(r.tone));
    h.assert(!ids(r).includes('dark'), 'it is not dark: ' + ids(r));
  },
  'core analyse: grain, softness and a small size are found': async ({ h }) => {
    const rn = rng(3);
    const grain = pic(W, H, (x, y) => { const i = (y * W + x) * 4, n = (rn() - 0.5) * 40; return [SHARP.data[i] + n, SHARP.data[i + 1] + n, SHARP.data[i + 2] + n]; });
    const g = Core.analyse(grain);
    h.assert(ids(g).includes('noisy'), 'grainy: ' + ids(g) + ' noise ' + g.noise.toFixed(1));
    h.assert(g.noise > 6.5, 'a lot of grain measures high: ' + g.noise);
    h.assert(Core.analyse(SHARP).noise < 1, 'a clean picture has no grain: ' + Core.analyse(SHARP).noise);
    const soft = Core.analyse(boxBlur(SHARP, 3, 3));
    h.assert(ids(soft).includes('blurry') || ids(soft).includes('soft'), 'soft: ' + ids(soft) + ' scale ' + soft.scale);
    h.assert(soft.scale < 1, 'the sharp size drops: ' + soft.scale);
    h.assert.equal(Core.analyse(SHARP).scale, 1, 'a sharp picture is sharp at its own size');
    const small = Core.analyse(scene(300, 200, 5));
    h.assert(ids(small).includes('small'), 'small: ' + ids(small));
    h.assert.equal(small.suggest.size, 4, 'a very small picture is suggested 4x');
    h.assert.equal(Core.analyse(scene(700, 500, 5)).suggest.size, 2, 'a small one 2x');
  },
  'core analyse: a clean sharp picture gets no findings and a gentle suggestion': async ({ h }) => {
    const r = Core.analyse(SHARP);
    h.assert.equal(r.found.length, 0, 'found: ' + ids(r));
    h.assert.equal(r.suggest.size, 1);
    h.assert(r.suggest.light <= 50 && r.suggest.clean <= 60, 'suggest ' + JSON.stringify(r.suggest));
  },

  'core light: see-through pixels are left alone, strength 0 is a no-op': async ({ h }) => {
    const dark = pic(300, 200, (x, y) => (x < 60 && y < 60 ? [30, 90, 200, 0] : [30 + (x * 3 + y) % 20, 40, 50 + (x + y * 2) % 25]));
    const rep = Core.analyse(dark);
    const a = copy(dark); Core.light(a, rep, 1);
    for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
      const i = (y * 300 + x) * 4;
      h.assert(a.data[i] === dark.data[i] && a.data[i + 1] === dark.data[i + 1] && a.data[i + 2] === dark.data[i + 2] && a.data[i + 3] === 0, 'a fully see-through pixel changed at ' + x + ',' + y);
    }
    let changed = 0; for (let i = 0; i < a.data.length; i += 4) if (a.data[i + 3] && (a.data[i] !== dark.data[i] || a.data[i + 1] !== dark.data[i + 1])) changed++;
    h.assert(changed > 1000, 'the visible pixels were changed: ' + changed);
    const z = copy(dark), back = Core.light(z, rep, 0);
    h.assert.equal(back, z, 'it returns the same picture');
    h.assert(Buffer.compare(Buffer.from(z.data.buffer), Buffer.from(dark.data.buffer)) === 0, 'strength 0 changed nothing');
    const half = copy(dark); Core.light(half, rep, 0.5);
    h.assert(mean(half) > mean(dark) && mean(half) < mean(a), 'half strength lands between: ' + [mean(dark), mean(half), mean(a)].map((v) => v.toFixed(1)).join(' < '));
  },
  'core light: a dark picture gets brighter, a grey one stays grey': async ({ h }) => {
    const dark = pic(W, H, (x, y) => { const i = (y * W + x) * 4; return [SHARP.data[i] * 0.12, SHARP.data[i + 1] * 0.12, SHARP.data[i + 2] * 0.12]; });
    const rep = Core.analyse(dark), out = copy(dark);
    Core.light(out, rep, 1);
    h.assert(mean(out) > mean(dark) * 1.8, 'brighter: ' + mean(dark).toFixed(1) + ' to ' + mean(out).toFixed(1));
    h.assert(mean(out, 1) > mean(dark, 1) * 1.8 && mean(out, 2) > mean(dark, 2) * 1.8, 'in every channel');
    const grey = pic(400, 300, (x, y) => { const v = 25 + ((x * 7 + y * 3) % 60) + (x > 200 ? 20 : 0); return [v, v, v]; });
    const g = copy(grey); Core.light(g, Core.analyse(grey), 1);
    let off = 0; for (let i = 0; i < g.data.length; i += 4) if (g.data[i] !== g.data[i + 1] || g.data[i + 1] !== g.data[i + 2]) off++;
    h.assert.equal(off, 0, off + ' pixels of a grey picture got a colour');
    h.assert(mean(g) > mean(grey), 'and it was brightened: ' + mean(grey).toFixed(1) + ' to ' + mean(g).toFixed(1));
  },
  'core align and invert: points go to the 512 px face picture and back': async ({ h }) => {
    /* The five face points seen through a known turn, size and shift. */
    const th = 0.3, k = 0.6, tx = 400, ty = 250, c = Math.cos(th) * k, s = Math.sin(th) * k;
    const toPhoto = (p) => [c * p[0] - s * p[1] + tx, s * p[0] + c * p[1] + ty];
    const pts = Core.FACE.map(toPhoto), m = Core.align(pts);
    h.assert(m, 'a transform');
    h.assert(Math.abs(m.size - 512 * k) < 0.01, 'the face picture covers ' + (512 * k).toFixed(1) + ' photo pixels, got ' + m.size);
    const apply = (t, p) => [t.a * p[0] + t.c * p[1] + t.e, t.b * p[0] + t.d * p[1] + t.f];
    pts.forEach((p, i) => { const q = apply(m, p); h.assert(Math.hypot(q[0] - Core.FACE[i][0], q[1] - Core.FACE[i][1]) < 0.01, 'point ' + i + ' lands on the template: ' + q); });
    const inv = Core.invert(m);
    Core.FACE.forEach((p, i) => { const q = apply(inv, p); h.assert(Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) < 0.01, 'point ' + i + ' comes back: ' + q); });
    [[10, 20], [300, 411], [511, 0]].forEach((p) => { const q = apply(inv, apply(m, p)); h.assert(Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6, 'a round trip of ' + p); });
    /* noisy points: the closest fit, and still invertible */
    const rn = rng(11), jit = pts.map((p) => [p[0] + (rn() - 0.5) * 2, p[1] + (rn() - 0.5) * 2]), m2 = Core.align(jit), back = Core.invert(m2);
    h.assert(Math.abs(m2.size - 512 * k) < 12, 'size with a little noise: ' + m2.size);
    const r = apply(back, apply(m2, [123, 77])); h.assert(Math.hypot(r[0] - 123, r[1] - 77) < 1e-6, 'noisy round trip');
    h.assert.equal(Core.align([[5, 5], [5, 5], [5, 5], [5, 5], [5, 5]]), null, 'all points in one place has no answer');
  },

  /* ---------------------------------------------------------------- the editor */
  'opening the editor downloads nothing: no request to a model host before Enhance is pressed': async ({ browser, base, h }) => {
    const file = await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK);
    const page = await openEditor(browser, base, h, 'desktop', file);
    await page.waitForTimeout(1500);
    h.assert.equal(page.modelHits.length, 0, 'requests after opening: ' + page.modelHits.join(' | '));
    h.assert.equal((await loadedModels(page)).length, 0, 'model requests since load: ' + (await loadedModels(page)).join(' | '));
    /* the light slider and the size buttons are free */
    await page.locator('#enh-light').fill('100');
    await page.waitForTimeout(700);
    await page.click('[data-size="2"]');
    await page.waitForTimeout(700);
    h.assert.equal(page.modelHits.length, 0, 'moving sliders requested: ' + page.modelHits.join(' | '));
    const go = await page.textContent('[data-act="enhance"]');
    h.assert(/Enhance/.test(go), 'button: ' + go);
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'cmd enhancePhoto opens the editor on the selected photo': async ({ browser, base, h }) => {
    const file = await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK);
    const page = await openEditor(browser, base, h, 'desktop', file);
    const st = await state(page);
    h.assert(st.open && st.width === 640 && st.height === 480, 'opened at the photo size: ' + st.width + 'x' + st.height);
    const r = await page.evaluate(() => { const b = document.querySelector('.bench'); return { role: b.getAttribute('role'), label: b.getAttribute('aria-label') }; });
    h.assert.equal(r.role, 'dialog'); h.assert(/Enhance photo/.test(r.label), r.label);
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'cmd enhancePhoto with no photo opens the Apps page, then the editor by itself once a photo is added': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await page.evaluate(() => window.LEStudio.cmd('enhancePhoto'));
    await page.waitForFunction(() => window.LEStudio.S.panel === 'apps' && (window.LEStudio.S.panelOpts || {}).app === 'enhance', null, { timeout: 15000 });
    await page.waitForTimeout(400);
    h.assert(!(await page.evaluate(() => !!(window.LEStudioEnhance && window.LEStudioEnhance.state().open))), 'not open yet');
    await h.addPhoto(page, await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK));
    await page.waitForFunction(() => window.LEStudioEnhance && window.LEStudioEnhance.state().open, null, { timeout: 20000 });
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  '?tool=photo-enhancer reaches the same place: the Apps page, then the editor after a photo is added': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=photo-enhancer', 'desktop');
    page.setDefaultTimeout(12000);
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.panel === 'apps' && (window.LEStudio.S.panelOpts || {}).app === 'enhance', null, { timeout: 20000 });
    h.assert(!(await page.evaluate(() => !!(window.LEStudioEnhance && window.LEStudioEnhance.state().open))), 'not open before a photo');
    await h.addPhoto(page, await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK));
    await page.waitForFunction(() => window.LEStudioEnhance && window.LEStudioEnhance.state().open, null, { timeout: 20000 });
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'the Apps page for a photo has a labelled button, the privacy line and no em dash': async ({ browser, base, h }) => {
    const file = await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK);
    const page = await h.openPhotoDesign(browser, base, 'desktop', file);
    const hits = watchModels(page);
    await h.select(page, [(await h.layers(page))[0].id]);
    await h.openPanel(page, 'apps', { app: 'enhance' });
    const b = page.locator('#sx-panel-body [data-act="open-enhance"]');
    await b.waitFor();
    h.assert(/Enhance this photo/.test(await b.innerText()), 'button label');
    const text = await page.evaluate(() => document.querySelector('#sx-panel-body').innerText);
    h.assert(/never leaves your device/.test(text), 'privacy line on the page: ' + text);
    h.assert(!/—/.test(text), 'no em dash on the page');
    h.assert(/640 × 480 px/.test(text), 'the size is shown: ' + text);
    await b.click();
    await page.waitForFunction(() => window.LEStudioEnhance && window.LEStudioEnhance.state().open, null, { timeout: 20000 });
    h.assert.equal(hits.length, 0, 'no download from opening: ' + hits.join(' | '));
  },

  'every control has a visible text label, no em dash, the privacy line, no sideways scroll (desktop and phone)': async ({ browser, base, h }) => {
    const file = await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK);
    for (const vp of ['desktop', 'phone']) {
      const page = await openEditor(browser, base, h, vp, file);
      const r = await page.evaluate(() => {
        const root = document.querySelector('.bench'), bad = [];
        root.querySelectorAll('button, [role=button], [role=radio]').forEach((b) => { if (!(b.innerText || b.textContent || '').trim()) bad.push('button without text: ' + b.outerHTML.slice(0, 120)); });
        root.querySelectorAll('input').forEach((i) => { const l = i.id && root.querySelector('label[for="' + i.id + '"]'); if (!l || !l.textContent.trim()) bad.push('input without a label: ' + i.outerHTML.slice(0, 120)); });
        const attrs = [...root.querySelectorAll('[aria-label],[title],[placeholder]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('placeholder')].join(' ')).join(' ');
        return { bad, text: root.textContent + ' ' + attrs, buttons: [...root.querySelectorAll('button')].map((b) => b.innerText.trim()),
          scroll: [root, root.querySelector('.bench-side'), root.querySelector('.bench-top')].map((e) => e.scrollWidth - e.clientWidth), root: root.getBoundingClientRect().width, vw: window.innerWidth };
      });
      h.assert.equal(r.bad.length, 0, vp + ': ' + r.bad.join(' | '));
      h.assert(!/—/.test(r.text), vp + ': an em dash in the editor');
      h.assert(/never leaves your device/i.test(r.text), vp + ': the privacy line');
      for (const want of ['Close', 'Enhance', 'Same size', '2× bigger', '4× bigger', 'Quick', 'Best', 'Use photo', 'Download', 'Before and after'])
        h.assert(r.buttons.some((t) => t.includes(want)), vp + ': a button says "' + want + '": ' + r.buttons.join(' / '));
      for (const want of ['Light and colour', 'Clean up and sharpen', 'Faces'])
        h.assert(r.text.includes(want), vp + ': a slider is called "' + want + '"');
      h.assert(r.scroll.every((n) => n <= 1), vp + ': sideways overflow ' + r.scroll.join(','));
      h.assert(r.root <= r.vw + 1, vp + ': the editor is wider than the screen');
      h.assert(await h.noOverflow(page), vp + ': the page scrolls sideways');
      await page.context().close();
    }
  },

  'it opens with what it found, and a photo with nothing to fix says so': async ({ browser, base, h }) => {
    const dark = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK));
    const tags = await dark.evaluate(() => [...document.querySelectorAll('.bench-tag[data-found]')].map((t) => t.getAttribute('data-found') + ':' + t.textContent));
    h.assert(tags.some((t) => /^dark:/.test(t)), 'tags: ' + tags);
    h.assert(tags.some((t) => /^small:/.test(t)), 'it is small as well: ' + tags);
    const st = await state(dark);
    h.assert(st.report.found.some((f) => f.id === 'dark'), 'the report is in the state');
    h.assert(st.light >= 70, 'the light slider starts strong for a dark photo: ' + st.light);
    h.assert.equal(await dark.inputValue('#enh-light'), String(st.light));
    h.assert(/Dark/.test(await dark.textContent('.bench-tags')), 'the tag is shown');
    await dark.context().close();
    const ok = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-clean-960x720.png', 960, 720, CLEAN));
    const s2 = await state(ok);
    h.assert.equal(s2.report.found.length, 0, 'findings in a clean photo: ' + s2.report.found.map((f) => f.id));
    h.assert(/Looks good already/.test(await ok.textContent('.bench-tags')), 'it says so: ' + await ok.textContent('.bench-tags'));
    await ok.locator('#enh-light').fill('0');
    h.assert(await ok.locator('.bench-acts [data-id=use]').isDisabled(), 'with nothing changed Use photo is off');
    h.assert.noErrors(ok, [/Failed to load resource/]);
  },

  'the light slider changes the shown picture at once, with no download': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK));
    await page.locator('#enh-light').fill('0');
    h.assert.equal((await state(page)).light, 0);
    h.assert.equal(await page.textContent('[data-step="light"] output'), 'Off');
    const off = await shown(page), same = await sameAsPhoto(page);
    h.assert(same.same, 'light off shows the photo itself (' + same.diff + ' values differ)');
    await page.locator('#enh-light').fill('100');
    h.assert.equal(await page.textContent('[data-step="light"] output'), '100%');
    const on = await shown(page);
    h.assert(on.lum > off.lum + 15, 'brighter with the light on: ' + off.lum.toFixed(1) + ' to ' + on.lum.toFixed(1));
    await page.locator('#enh-light').fill('50');
    const mid = await shown(page);
    h.assert(mid.lum > off.lum && mid.lum < on.lum, 'half way between: ' + [off.lum, mid.lum, on.lum].map((v) => v.toFixed(1)).join(' < '));
    h.assert(!(await page.locator('.bench-acts [data-id=use]').isDisabled()), 'Use photo is on once the light is');
    h.assert.equal(page.modelHits.length, 0, 'no download: ' + page.modelHits.join(' | '));
    h.assert.equal((await state(page)).done, null, 'nothing was run');
  },

  'sizes that are too large are refused with a reason': async ({ browser, base, h }) => {
    /* 2200 x 1700 is 3.7 megapixels: 2x (15 MP) fits, 4x (60 MP) is more than any device here holds */
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-big-2200x1700.jpg', 2200, 1700, DARK, 'image/jpeg'));
    const lim = await page.evaluate(() => { const l = LE.enhance.sizes(2200, 1700); return { two: l[2], four: l[4], huge: LE.enhance.sizes(9000, 7000)[2] }; });
    h.assert(lim.two.ok, '2x fits: ' + JSON.stringify(lim.two));
    h.assert(!lim.four.ok && /megapixel|too|more than/i.test(lim.four.why), '4x is refused with a reason: ' + JSON.stringify(lim.four));
    h.assert(!lim.huge.ok && lim.huge.why, '2x of a huge photo is refused with a reason: ' + JSON.stringify(lim.huge));
    h.assert.equal(await page.getAttribute('[data-size="4"]', 'aria-disabled'), 'true', 'the 4x button is marked off');
    h.assert(/Too big here/.test(await page.textContent('[data-size="4"]')), 'and says so: ' + await page.textContent('[data-size="4"]'));
    h.assert.equal(await page.getAttribute('[data-size="2"]', 'aria-disabled'), null);
    await page.click('[data-size="4"]', { force: true });   /* aria-disabled: Playwright would wait for it */
    h.assert.equal((await state(page)).size, 1, 'pressing it changes nothing');
    const say = await page.textContent('.bench-status');
    h.assert(say.trim().length > 10 && /megapixel|more than|too/i.test(say), 'the reason is said: ' + say);
    await page.click('[data-size="2"]');
    h.assert.equal((await state(page)).size, 2, 'a size that fits can be picked');
    h.assert.equal(await page.getAttribute('[data-size="2"]', 'aria-checked'), 'true');
  },

  'Best is unavailable with a reason without WebGPU, and Quick still works': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK));
    const st = await state(page);
    h.assert.equal(st.status.best.state, 'unsupported', 'headless Chromium has no usable graphics card here: ' + JSON.stringify(st.status.best));
    h.assert(st.status.best.why.length > 10, 'with a reason: ' + st.status.best.why);
    h.assert.equal(await page.getAttribute('[data-tier="best"]', 'aria-disabled'), 'true');
    h.assert(await page.locator('[data-tier="best"] small.is-off').count() === 1 && (await page.textContent('[data-tier="best"] small.is-off')).includes(st.status.best.why), 'the reason is shown under Best');
    await page.click('[data-tier="best"]', { force: true });
    h.assert.equal((await state(page)).tier, 'quick', 'Best cannot be picked');
    h.assert(await page.textContent('.bench-status').then((t) => t.includes(st.status.best.why)), 'and the reason is said');
    h.assert(st.status.quick.state === 'ready' || st.status.quick.state === 'download', 'Quick is available: ' + JSON.stringify(st.status.quick));
    h.assert.equal(await page.getAttribute('[data-tier="quick"]', 'aria-checked'), 'true');
    h.assert(!(await page.locator('[data-act="enhance"]').isDisabled()), 'Enhance is on');
    h.assert(st.status.faces.state === 'unsupported', 'faces need the same card: ' + JSON.stringify(st.status.faces));
    h.assert(/Pick Best/.test(await page.textContent('[data-step="face"] .bench-note')), 'the faces slider says why it is off');
    h.assert(await page.locator('#enh-face').isDisabled(), 'and is off');
  },

  'Enhance with every strength at zero says what to do and runs nothing': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK), { ready: true });
    await page.evaluate(() => { window.__cleans = 0; const c = LE.enhance.clean; LE.enhance.clean = function () { window.__cleans++; return c.apply(this, arguments); }; });
    await page.evaluate(() => LEStudioEnhance.set({ clean: 0, size: 1 }));
    const r = await page.evaluate(() => LEStudioEnhance.run());
    h.assert.equal(r, null);
    h.assert.equal(await page.evaluate(() => window.__cleans), 0, 'nothing ran');
    h.assert(/Turn up Clean up and sharpen/.test(await page.textContent('.bench-status')), 'it says what to do: ' + await page.textContent('.bench-status'));
  },

  'Stop during a run leaves the photo unchanged': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK), { ready: true });
    await page.evaluate(() => {
      LE.enhance.clean = (photo, o) => new Promise((res, rej) => {
        o.onProgress({ stage: 'clean', fraction: 0.2, left: 20000 });
        o.signal.addEventListener('abort', () => rej(Object.assign(new Error('Cancelled'), { name: 'AbortError', code: 'cancelled' })));
      });
      LEStudioEnhance.set({ light: 0, clean: 80, size: 1 });
    });
    page.evaluate(() => { window.__run = LEStudioEnhance.run(); });
    await page.waitForSelector('.bench-busy:not([hidden]) [data-act="stop"]');
    h.assert((await state(page)).busy, 'busy');
    h.assert(await page.locator('[data-act="enhance"]').isDisabled(), 'Enhance is off while it runs');
    h.assert(await page.locator('.bench-acts [data-id=use]').isDisabled(), 'Use photo is off while it runs');
    await page.click('.bench-busy [data-act="stop"]');
    await page.waitForFunction(() => !LEStudioEnhance.state().busy, null, { timeout: 10000 });
    const st = await state(page);
    h.assert.equal(st.done, null, 'no result was kept');
    h.assert(/Stopped\. Your photo is unchanged/.test(await page.textContent('.bench-status')), 'it says so: ' + await page.textContent('.bench-status'));
    const same = await sameAsPhoto(page);
    h.assert(same.same, 'the picture is still the photo (' + same.diff + ' values differ)');
    h.assert(await page.locator('.bench-acts [data-id=use]').isDisabled(), 'nothing to use');
    h.assert(!(await page.locator('[data-act="enhance"]').isDisabled()), 'Enhance can be pressed again');
    await page.evaluate(() => { LE.enhance.clean = () => Promise.reject(Object.assign(new Error('x'), { code: 'engine' })); });
  },

  'Use photo patches the layer, is one undo step, and Undo brings the original back': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK));
    const before = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], c = LEStudio.mem[l.src].canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return { src: l.src, n: LEStudio.scene.layers().length, w: l.w, h: l.h, sum: s }; });
    await page.locator('#enh-light').fill('100');
    await page.click('.bench-acts [data-id=use]');
    await page.waitForFunction(() => !LEStudioEnhance.state().open, null, { timeout: 30000 });
    const after = await page.evaluate(() => { const l = LEStudio.scene.layers()[0]; return { src: l.src, n: LEStudio.scene.layers().length, w: l.w, h: l.h }; });
    h.assert(after.src !== before.src, 'the layer has new pixels');
    h.assert.equal(after.n, before.n); h.assert.equal(after.w, before.w); h.assert.equal(after.h, before.h);
    await page.waitForFunction(() => { const m = LEStudio.mem[LEStudio.scene.layers()[0].src]; return m && m.canvas; }, null, { timeout: 15000 });
    const now = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], c = LEStudio.mem[l.src].canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return { w: c.width, h: c.height, sum: s }; });
    h.assert.equal(now.w + 'x' + now.h, '640x480', 'the same size');
    h.assert(now.sum > before.sum * 1.15, 'brighter: ' + before.sum + ' to ' + now.sum);
    h.assert(/Your photo is enhanced/.test(await page.evaluate(() => document.body.innerText)), 'a toast says so');
    await page.evaluate(() => LEStudio.cmd('undo'));
    await page.waitForFunction((s) => LEStudio.scene.layers()[0].src === s, before.src, { timeout: 10000 });
    h.assert.equal(await page.evaluate(() => LEStudio.scene.layers().length), before.n, 'one undo is enough: the original is back');
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'closing with nothing done closes at once and leaves the design as it was': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-dark-640x480.png', 640, 480, DARK), { ready: true });
    const src = await page.evaluate(() => LEStudio.scene.layers()[0].src);
    await page.click('.bench-top [data-act="cancel"]');
    await page.waitForFunction(() => !LEStudioEnhance.state().open, null, { timeout: 5000 });   /* nothing done: closes at once */
    h.assert.equal(await page.evaluate(() => LEStudio.scene.layers()[0].src), src);
    h.assert.equal(await page.evaluate(() => document.querySelectorAll('.bench').length), 0);
  },

  'transparency survives Use photo: a PNG with a see-through corner keeps it': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', await makeFile(browser, base, 'enh-corner-480x360.png', 480, 360, CORNER));
    const probe = (x, y) => page.evaluate(([px, py]) => { const l = LEStudio.scene.layers()[0], c = (window.LEStudioEnhance.state().open ? null : LEStudio.mem[l.src].canvas); return c ? Array.from(c.getContext('2d').getImageData(px, py, 1, 1).data) : null; }, [x, y]);
    await page.locator('#enh-light').fill('100');
    const mid = await page.evaluate(async () => { const c = await LEStudioEnhance.result(), g = c.getContext('2d'); return { corner: Array.from(g.getImageData(10, 10, 1, 1).data), solid: Array.from(g.getImageData(300, 250, 1, 1).data), w: c.width }; });
    h.assert.equal(mid.corner[3], 0, 'the corner is see-through in the shown picture');
    h.assert.equal(mid.solid[3], 255, 'the rest is solid');
    await page.click('.bench-acts [data-id=use]');
    await page.waitForFunction(() => !LEStudioEnhance.state().open, null, { timeout: 30000 });
    await page.waitForFunction(() => { const m = LEStudio.mem[LEStudio.scene.layers()[0].src]; return m && m.canvas; }, null, { timeout: 15000 });
    const c = await probe(10, 10), s = await probe(300, 250);
    h.assert.equal(c[3], 0, 'the corner of the new photo is still see-through');
    h.assert.equal(s[3], 255, 'the rest is solid');
    const type = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], m = LEStudio.mem[l.src]; return (m.meta && (m.meta.type || m.meta.name)) || ''; });
    h.assert(/png/i.test(type), 'saved as a PNG: ' + type);
  },

  /* ---------------------------------------------------------------- with the real model */
  'the real model: a result of the right size at 1x and 2x, strengths change afterwards without a second run, Use photo': async ({ browser, base, h }) => {
    if (!HAVE_MODEL) return skip('the upscale model is not in assets/models/upscale/ (node scripts/fetch-models.js upscale)');
    const file = await h.makeJpeg(browser, base, 200, 150, 'enh-real-200x150.jpg');
    const page = await openEditor(browser, base, h, 'desktop', file, { model: true });
    h.assert.equal(page.seen.hf, 0, 'nothing from Hugging Face before Enhance');
    h.assert.equal(page.modelHits.length, 0, 'no model request before Enhance: ' + page.modelHits.join(' | '));
    await page.evaluate(() => { window.__cleans = 0; const c = LE.enhance.clean; LE.enhance.clean = function () { window.__cleans++; return c.apply(this, arguments); }; });
    /* 1x */
    await page.evaluate(() => LEStudioEnhance.set({ light: 0, clean: 100, size: 1, tier: 'quick' }));
    const r1 = await page.evaluate(() => LEStudioEnhance.run());
    h.assert(r1, 'the run ended with a result: ' + await page.textContent('.bench-status'));
    let st = await state(page);
    h.assert.equal(st.done.ran, 'quick');
    h.assert.equal(st.done.width + 'x' + st.done.height, '200x150', 'the cleaned picture is the photo size');
    h.assert.equal(page.seen.hf, 1, 'the model came from Hugging Face once');
    let s1 = await shown(page);
    h.assert.equal(s1.w + 'x' + s1.h, '200x150');
    h.assert(await page.evaluate(() => LEBench.current().comparing()), 'before and after opens by itself');
    h.assert(!(await page.locator('.bench-acts [data-id=use]').isDisabled()), 'Use photo is on');
    /* strengths afterwards: no second run */
    await page.evaluate(() => LEStudioEnhance.set({ clean: 0 }));
    let same = await sameAsPhoto(page);
    h.assert(same.same, 'clean at 0 is the photo again (' + same.diff + ' values differ)');
    await page.evaluate(() => LEStudioEnhance.set({ clean: 100 }));
    const full = await page.evaluate(async () => { const c = await LEStudioEnhance.result(), o = LEStudio.mem[LEStudio.scene.layers()[0].src].canvas, a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, b = o.getContext('2d').getImageData(0, 0, o.width, o.height).data; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return n / (a.length / 4); });
    h.assert(full > 0.1, 'the model changed the picture: ' + (full * 100).toFixed(1) + '% of pixels');
    await page.evaluate(() => LEStudioEnhance.set({ light: 60 }));
    await shown(page);
    h.assert.equal(await page.evaluate(() => window.__cleans), 1, 'strengths were changed without running the model again');
    /* 2x */
    await page.evaluate(() => LEStudioEnhance.set({ light: 0, size: 2 }));
    h.assert(/Enhance with these settings/.test(await page.textContent('[data-act="enhance"]')), 'the button says the settings changed: ' + await page.textContent('[data-act="enhance"]'));
    const r2 = await page.evaluate(() => LEStudioEnhance.run());
    h.assert(r2, 'the 2x run ended with a result: ' + await page.textContent('.bench-status'));
    st = await state(page);
    h.assert.equal(st.done.width + 'x' + st.done.height, '400x300', 'twice the size');
    h.assert.equal(page.seen.hf, 1, 'the model was not fetched again');
    h.assert.equal(await page.evaluate(() => window.__cleans), 2);
    const s2 = await shown(page);
    h.assert.equal(s2.w + 'x' + s2.h, '400x300', 'the picture to use is twice the size');
    /* closing now would lose the result: it asks */
    await page.click('.bench-top [data-act="cancel"]');
    await page.locator('.bench-ask').waitFor({ state: 'visible' });
    h.assert(/Close without using your changes\?/.test(await page.locator('.bench-ask').innerText()), 'the question');
    await page.click('.bench-ask [data-id="keep"]');
    h.assert((await state(page)).open && (await state(page)).done, 'Keep editing keeps the result');
    /* Use photo */
    const before = await page.evaluate(() => LEStudio.scene.layers()[0].src);
    await page.click('.bench-acts [data-id=use]');
    await page.waitForFunction(() => !LEStudioEnhance.state().open, null, { timeout: 60000 });
    await page.waitForFunction(() => { const m = LEStudio.mem[LEStudio.scene.layers()[0].src]; return m && m.canvas && m.canvas.width === 400; }, null, { timeout: 20000 });
    const out = await page.evaluate(() => { const l = LEStudio.scene.layers()[0]; return { src: l.src, w: l.w, scale: LEStudio.S.exportOpts.scale }; });
    h.assert(out.src !== before, 'new pixels');
    h.assert(out.scale >= 2, 'downloads are set to carry the new detail: ' + out.scale);
    await page.evaluate(() => LEStudio.cmd('undo'));
    await page.waitForFunction((s) => LEStudio.scene.layers()[0].src === s, before, { timeout: 10000 });
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'the real model: transparency survives a run': async ({ browser, base, h }) => {
    if (!HAVE_MODEL) return skip('the upscale model is not in assets/models/upscale/');
    const file = await makeFile(browser, base, 'enh-corner-200x150.png', 200, 150, CORNER);
    const page = await openEditor(browser, base, h, 'desktop', file, { model: true });
    await page.evaluate(() => LEStudioEnhance.set({ light: 0, clean: 100, size: 1, tier: 'quick' }));
    h.assert(await page.evaluate(() => LEStudioEnhance.run()), 'a result: ' + await page.textContent('.bench-status'));
    const r = await page.evaluate(async () => { const c = await LEStudioEnhance.result(), g = c.getContext('2d'); return { corner: Array.from(g.getImageData(5, 5, 1, 1).data), edge: Array.from(g.getImageData(48, 5, 1, 1).data), solid: Array.from(g.getImageData(150, 100, 1, 1).data), w: c.width, h: c.height }; });
    h.assert.equal(r.w + 'x' + r.h, '200x150');
    h.assert.equal(r.corner[3], 0, 'the see-through corner is still see-through after the model');
    h.assert.equal(r.solid[3], 255, 'the rest is solid');
    await page.click('.bench-acts [data-id=use]');
    await page.waitForFunction(() => !LEStudioEnhance.state().open, null, { timeout: 60000 });
    await page.waitForFunction(() => { const m = LEStudio.mem[LEStudio.scene.layers()[0].src]; return m && m.canvas; }, null, { timeout: 15000 });
    const a = await page.evaluate(() => { const c = LEStudio.mem[LEStudio.scene.layers()[0].src].canvas, g = c.getContext('2d'); return [g.getImageData(5, 5, 1, 1).data[3], g.getImageData(150, 100, 1, 1).data[3]]; });
    h.assert.equal(a.join(','), '0,255', 'and in the design');
  },

  'the upscale worker: feather, infer and speed (a multi-tile picture has no gaps and keeps its size)': async ({ browser, base, h }) => {
    if (!HAVE_MODEL) return skip('the upscale model is not in assets/models/upscale/');
    const page = await h.open(browser, base, '/404.html', 'desktop');
    const r = await page.evaluate(async ([root]) => {
      const bytes = await (await fetch(root + '/assets/models/upscale/realesr-general-x4v3.onnx')).arrayBuffer();
      const w = new Worker(root + '/assets/js/le-upscale-worker.js'); let seq = 0; const pend = {}, prog = {};
      w.onmessage = (e) => { const d = e.data; if (d.type === 'progress') { prog[d.id] = d; return; } const p = pend[d.id]; if (p) { delete pend[d.id]; d.ok ? p.res(d) : p.rej(new Error(d.error)); } };
      const call = (type, m, tr) => new Promise((res, rej) => { const id = ++seq; pend[id] = { res, rej }; w.postMessage(Object.assign({ id, type }, m), tr || []); });
      const out = {};
      try {
        out.init = await call('init', { bytes, ep: 'wasm', ortBase: root + '/assets/vendor/ort/', webgpuBase: null }, [bytes]);
        /* a bright picture: a black pixel in the result can only be a gap */
        const W = 130, H = 90, px = new Uint8ClampedArray(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, v = 150 + ((x * 3 + y * 5) % 60); px[i] = v; px[i + 1] = 255 - (x * 90 / W) | 0; px[i + 2] = 120 + (y * 100 / H) | 0; px[i + 3] = 255; }
        const run = async (factor, feather) => {
          const res = await call('run', { width: W, height: H, data: px.slice().buffer, factor, method: 'ai', tile: 40, pad: 16, feather });
          const d = new Uint8ClampedArray(res.data); let dark = 0, notSolid = 0, sum = 0;
          for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] < 60) dark++; if (d[i + 3] !== 255) notSolid++; sum += d[i] + d[i + 1] + d[i + 2]; }
          return { w: res.width, h: res.height, dark, notSolid, mean: sum / (d.length / 4), ep: res.ep, d };
        };
        const cut = await run(1, 0), fade = await run(1, 8), fade2 = await run(2, 8);
        out.cut = { w: cut.w, h: cut.h, dark: cut.dark, notSolid: cut.notSolid, mean: cut.mean };
        out.fade = { w: fade.w, h: fade.h, dark: fade.dark, notSolid: fade.notSolid, mean: fade.mean, ep: fade.ep };
        out.fade2 = { w: fade2.w, h: fade2.h, dark: fade2.dark, notSolid: fade2.notSolid };
        let diff = 0; for (let i = 0; i < cut.d.length; i += 4) diff += Math.abs(cut.d[i] - fade.d[i]) + Math.abs(cut.d[i + 1] - fade.d[i + 1]) + Math.abs(cut.d[i + 2] - fade.d[i + 2]);
        out.diff = diff / (cut.d.length / 4) / 3;
        out.tiles = Math.ceil(W / 40) * Math.ceil(H / 40);
        out.progress = Object.values(prog).map((p) => p.done + '/' + p.total).slice(-1)[0];
        const sp = await call('speed', { tile: 40, pad: 16 }); out.perPixel = sp.perPixel;
        const side = 32, inp = new Float32Array(3 * side * side).fill(0.5), inf = await call('infer', { data: inp.buffer, dims: [1, 3, side, side] }, [inp.buffer]);
        const o = new Float32Array(inf.data); out.inferLen = o.length; out.inferFinite = o.every((v) => Number.isFinite(v)); out.inferMean = o.reduce((a, b) => a + b, 0) / o.length;
      } catch (e) { out.error = String(e && e.message || e); } finally { w.terminate(); }
      return out;
    }, [base]);
    h.assert(!r.error, 'worker: ' + r.error);
    h.assert.equal(r.init.ep, 'wasm');
    h.assert(r.tiles >= 9, 'the picture is several tiles: ' + r.tiles);
    h.assert.equal(r.cut.w + 'x' + r.cut.h, '130x90', 'factor 1 keeps the size');
    h.assert.equal(r.fade.w + 'x' + r.fade.h, '130x90', 'feathered output keeps the size');
    h.assert.equal(r.fade2.w + 'x' + r.fade2.h, '260x180', 'feathered 2x is twice the size');
    h.assert.equal(r.fade.dark, 0, 'no gaps in the feathered picture (' + r.fade.dark + ' black pixels)');
    h.assert.equal(r.fade2.dark, 0, 'no gaps at 2x (' + r.fade2.dark + ' black pixels)');
    h.assert.equal(r.cut.dark, 0, 'nor without feathering');
    h.assert.equal(r.fade.notSolid + r.fade2.notSolid + r.cut.notSolid, 0, 'every pixel is solid');
    h.assert(Math.abs(r.fade.mean - r.cut.mean) < 6, 'feathering does not change the picture overall: ' + r.fade.mean.toFixed(1) + ' vs ' + r.cut.mean.toFixed(1));
    h.assert(r.diff < 12, 'the two agree pixel by pixel on average: ' + r.diff.toFixed(2));
    h.assert(r.perPixel > 0, 'speed: ' + r.perPixel);
    h.assert.equal(r.inferLen, 3 * 128 * 128, 'infer returns the model output at 4x');
    h.assert(r.inferFinite && Math.abs(r.inferMean - 0.5) < 0.2, 'infer on a grey picture gives a grey one: ' + r.inferMean);
  },

  'LE.enhance.clean with a multi-tile picture returns the same size with no gaps (Quick)': async ({ browser, base, h }) => {
    if (!HAVE_MODEL) return skip('the upscale model is not in assets/models/upscale/');
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await serveModel(page);
    await page.waitForFunction(() => window.LE && LE.modules);
    await page.evaluate(() => LE.modules.need('enhancelib'));
    const r = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 200; c.height = 150; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 200, 150); g.addColorStop(0, '#e0c080'); g.addColorStop(1, '#80c0f0'); x.fillStyle = g; x.fillRect(0, 0, 200, 150);
      x.fillStyle = '#f0f0f0'; x.fillRect(40, 40, 80, 60);
      const out = {};
      for (const size of [2]) {
        const res = await LE.enhance.clean(c, { tier: 'quick', size, report: { scale: 1 } });
        const d = res.canvas.getContext('2d').getImageData(0, 0, res.canvas.width, res.canvas.height).data; let dark = 0, notSolid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] < 90) dark++; if (d[i + 3] !== 255) notSolid++; }
        out[size] = { w: res.canvas.width, h: res.canvas.height, dark, notSolid, tier: res.tier, model: res.model };
      }
      return out;
    });
    h.assert.equal(r[2].w + 'x' + r[2].h, '400x300');
    h.assert.equal(r[2].dark, 0, 'no gaps: ' + JSON.stringify(r));
    h.assert.equal(r[2].notSolid, 0, 'every pixel is solid');
    h.assert.equal(r[2].tier, 'quick');
  }
};
