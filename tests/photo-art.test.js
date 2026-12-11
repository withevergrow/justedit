'use strict';
/* Photo to art (docs/ART.md): the engine (assets/js/le-art.js, LE.art), the shared controls (le-art-ui.js), the tool pages
   /photo-to-sketch/, /photo-to-painting/, /photo-to-cartoon/ (le-tool-art.js, window.LEArtPage) and the Design Studio panel
   "Turn into art" (le-studio-art.js, window.LEStudioArt).
   a. Engine in node: every style, determinism, seams between bands, the same drawing at two sizes, see-through areas.
   b. Engine in the page: a rough picture first, Stop, no Worker, the memory limit.
   c. Tool pages: nothing loads before a photo, thumbnails, the groups, change a style and a slider, hold to compare,
      the download at the photo's full size, the hand-off to the studio, phone size.
   d. Studio: use, undo, redo, back to the photo, edit again, crop, save and reload, design file, .jepack, phone drawer. */
const path = require('path');
const fs = require('fs');
const cases = {};
const ROOT = path.resolve(__dirname, '..');
const ART_JS = path.join(ROOT, 'assets', 'js', 'le-art.js');
const PETS = path.join(ROOT, 'assets', 'photos', 'stock', 'pets', 'pets-003.webp');
const PORTRAIT = path.join(ROOT, 'assets', 'photos', 'stock', 'portrait-lifestyle', 'portrait-lifestyle-010.webp');
const IDS = ['pencil', 'colourpencil', 'charcoal', 'ink', 'hatch', 'lineart', 'blueprint', 'oil', 'impasto', 'impression', 'watercolour', 'gouache', 'pointillism', 'cartoon', 'popart', 'halftone', 'lowpoly', 'glass', 'linocut', 'pixel'];
const GROUPS = { sketch: IDS.slice(0, 7), painting: IDS.slice(7, 13), more: IDS.slice(13) };
const log = (...a) => console.log('    [photo-art]', ...a);

/* ---------------- engine in node ---------------- */
function engine() { delete require.cache[ART_JS]; return require(ART_JS); }
/* A picture with a smooth gradient, a disc, a bar and a little noise (the same every time). */
function synth(w, hh, hole) {
  const d = new Uint8ClampedArray(w * hh * 4);
  let s = 12345;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let R = x / w * 255, G = y / hh * 255, B = 128 + 60 * Math.sin(x / 30);
    const dx = x - w * 0.5, dy = y - hh * 0.5;
    if (dx * dx + dy * dy < (hh * 0.25) ** 2) { R = 220; G = 60; B = 40; }
    if (x > w * 0.1 && x < w * 0.3 && y > hh * 0.6 && y < hh * 0.9) { R = 30; G = 90; B = 200; }
    const n = (rnd() - 0.5) * 20;
    d[i] = R + n; d[i + 1] = G + n; d[i + 2] = B + n; d[i + 3] = 255;
    if (hole && x > w * 0.7 && y < hh * 0.3) d[i + 3] = 0;
  }
  return { w, h: hh, data: d };
}
const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.length), Buffer.from(b.buffer, b.byteOffset, b.length)) === 0;
const stats = (d) => {
  let sum = 0, sq = 0, n = d.length / 4, notOpaque = 0;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += v; sq += v * v; if (d[i + 3] !== 255) notOpaque++; }
  const mean = sum / n;
  return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)), notOpaque };
};
/* The picture as the mean of k x k blocks: it does not mind where a hatch line or a dot falls, only how dark and how coloured a place is. */
function blocks(d, W, H, k) {
  const bw = Math.floor(W / k), bh = Math.floor(H / k), o = [];
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) s += d[((by * k + y) * W + bx * k + x) * 4 + c];
    o.push(s / (k * k));
  }
  return o;
}
const meanDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

cases['engine: 20 styles in three groups, and each draws a finite, opaque picture that is not flat'] = async ({ h }) => {
  const A = engine();
  const list = A.styles();
  h.assert.equal(list.map((s) => s.id).join(), IDS.join(), 'the styles and their order');
  ['sketch', 'painting', 'more'].forEach((g) => h.assert.equal(list.filter((s) => s.group === g).map((s) => s.id).join(), GROUPS[g].join(), 'group ' + g));
  const o = A.options({ style: 'oil', strength: 400, detail: -5, colour: 'nonsense' });
  h.assert(o.strength <= 100 && o.detail >= 0 && ['full', 'soft', 'bw'].includes(o.colour), 'options() clamps: ' + JSON.stringify(o));
  const src = synth(400, 300), seen = {};
  for (const id of IDS) {
    const t0 = Date.now(), r = A.render(src, { style: id });
    const st = stats(r.data);
    h.assert(r.w === 400 && r.h === 300 && r.data.length === 400 * 300 * 4, id + ' output size ' + r.w + 'x' + r.h + ' length ' + r.data.length);
    h.assert.equal(st.notOpaque, 0, id + ': every pixel of an opaque photo stays opaque');
    h.assert(isFinite(st.mean) && st.mean > 8 && st.mean < 254.5, id + ': mean grey ' + st.mean.toFixed(1) + ' is neither black nor white');
    h.assert(st.sd > 8, id + ': not flat, spread of grey ' + st.sd.toFixed(1));
    /* a NaN would have been written as 0: no large pure black block (a 20 x 20 square of 0,0,0 with 255 alpha) */
    let blackBlock = false;
    for (let y = 0; y + 20 <= 300 && !blackBlock; y += 20) for (let x = 0; x + 20 <= 400 && !blackBlock; x += 20) {
      let all = true;
      for (let j = 0; j < 20 && all; j++) for (let i = 0; i < 20; i++) { const p = ((y + j) * 400 + x + i) * 4; if (r.data[p] | r.data[p + 1] | r.data[p + 2]) { all = false; break; } }
      if (all && id !== 'linocut' && id !== 'ink' && id !== 'blueprint') blackBlock = true;
    }
    h.assert(!blackBlock, id + ': no 20 x 20 block of pure black');
    seen[id] = Date.now() - t0;
  }
  log('node render ms at 400x300:', JSON.stringify(seen));
};

cases['engine: the same options and seed give the same bytes, and another seed changes the stroke styles'] = async ({ h }) => {
  const A = engine(), src = synth(400, 300);
  const moves = [], still = [];
  for (const id of IDS) {
    const a = A.render(src, { style: id, seed: 5 }), b = A.render(src, { style: id, seed: 5 }), c = A.render(src, { style: id, seed: 99 });
    h.assert(same(a.data, b.data), id + ': two renders with one seed are byte for byte the same');
    (same(a.data, c.data) ? still : moves).push(id);
  }
  /* the drawn and painted styles all depend on the seed */
  ['pencil', 'colourpencil', 'charcoal', 'hatch', 'oil', 'impasto', 'impression', 'watercolour', 'gouache', 'pointillism', 'popart', 'lowpoly', 'glass', 'linocut', 'pixel'].forEach((id) => h.assert(moves.includes(id), id + ' changes with the seed (those that did: ' + moves.join(' ') + ')'));
  h.assert(moves.length >= 15, 'at least 15 styles change with the seed, got ' + moves.length);
  log('seed does not change:', still.join(' '));
};

cases['engine: drawing in several bands of rows joins byte for byte with drawing in one, in every style'] = async ({ h }) => {
  const A = engine(), src = synth(400, 300), W = 400, H = 300;
  for (const id of IDS) {
    const g = A.analyse(src, { style: id });
    let st = g.next(); while (!st.done) st = g.next();
    const F = st.value, one = A.compose(F, { style: id }, W, H, 0, H);
    const parts = [[0, 77], [77, 150], [150, 151], [151, 299], [299, 300]].map(([a, b]) => A.compose(F, { style: id }, W, H, a, b));
    h.assert.equal(parts.reduce((n, p) => n + p.length, 0), one.length, id + ': the bands cover every row once');
    h.assert(same(Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.length))), one), id + ': five uneven bands equal one band (a seam)');
  }
};

cases['engine: the worker host sends bands that assemble into exactly what drawing all at once gives'] = async ({ h }) => {
  const A = engine(), src = synth(400, 300), W = 400, H = 300;
  for (const id of ['pencil', 'oil', 'watercolour', 'halftone']) {
    const out = new Uint8ClampedArray(W * H * 4);
    let bands = 0, rows = 0, finish, stop;
    const done = new Promise((res, rej) => { finish = res; stop = rej; });
    const host = A.Host((m) => {
      if (m.t === 'band') { bands++; rows += m.rows; out.set(new Uint8ClampedArray(m.buf), m.y * m.W * 4); }
      else if (m.t === 'done') finish(m);
      else if (m.t === 'fail') stop(new Error(id + ' failed: ' + m.code + ' ' + m.message));
    });
    host({ t: 'src', w: src.w, h: src.h, buf: src.data.slice().buffer });
    host({ t: 'run', job: 1, opts: { style: id }, long: Math.max(W, H), W, H, bandPx: 20000 });
    await done;
    h.assert(bands > 3 && rows === H, id + ': ' + bands + ' bands, ' + rows + ' rows');
    h.assert(same(out, A.render(src, { style: id }).data), id + ': the assembled bands equal the one-piece render');
  }
};

cases['engine: the same picture at 1x, 2x and half size looks the same (mean of 8-pixel blocks)'] = async ({ h }) => {
  const A = engine(), src = synth(400, 300), rows = [];
  let worst = 0, total = 0;
  for (const id of IDS) {
    const r1 = A.render(src, { style: id, seed: 5 }), r2 = A.render(src, { style: id, seed: 5 }, 800, 600), rh = A.render(src, { style: id, seed: 5 }, 200, 150);
    const up = meanDiff(blocks(r1.data, 400, 300, 8), blocks(r2.data, 800, 600, 16)), down = meanDiff(blocks(r1.data, 400, 300, 8), blocks(rh.data, 200, 150, 4));
    rows.push(id + ' 2x ' + up.toFixed(2) + ' half ' + down.toFixed(2));
    worst = Math.max(worst, up, down); total += up;
    /* a control: a different style is far from this one, so the tolerance below means something */
    h.assert(up < 9 && down < 12, id + ': 2x ' + up.toFixed(2) + ' and half size ' + down.toFixed(2) + ' (mean grey levels of a block, 0 to 255) are close');
  }
  const mean = total / IDS.length;
  h.assert(mean < 3, 'on average the 2x drawing differs ' + mean.toFixed(2) + ' levels per block');
  const ctl = meanDiff(blocks(A.render(src, { style: 'pencil' }).data, 400, 300, 8), blocks(A.render(src, { style: 'pixel' }).data, 400, 300, 8));
  h.assert(ctl > 20, 'control: pencil against pixel differ by ' + ctl.toFixed(1) + ', far above the tolerance');
  log('scale match, block-mean difference (0..255):', rows.join('; '), '| worst', worst.toFixed(2), 'mean 2x', mean.toFixed(2));
};

cases['engine: a see-through part of the photo stays see-through and the rest stays opaque'] = async ({ h }) => {
  const A = engine(), W = 400, H = 300, src = synth(W, H, true);
  for (const id of IDS) {
    const r = A.render(src, { style: id });
    let clear = 0, edge = 0, leakIn = 0, wrongOut = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = r.data[(y * W + x) * 4 + 3];
      if (x >= 292 && y <= 78) { clear++; if (a > 8) leakIn++; }          /* well inside the hole (hole: x > 280 and y < 90) */
      else if (x <= 268 || y >= 102) { if (a !== 255) wrongOut++; }       /* well outside */
      else edge++;
    }
    h.assert(clear > 8000 && edge > 0, 'the test regions exist');
    h.assert.equal(leakIn, 0, id + ': pixels well inside the see-through part that became visible');
    h.assert.equal(wrongOut, 0, id + ': pixels well outside it that lost their opacity');
  }
};

/* ---------------- engine in the page ---------------- */
async function enginePage(browser, base, h, init, vp) {
  const page = await h.open(browser, base, '/photo-to-sketch/', vp || 'desktop', init ? { } : undefined);
  page.setDefaultTimeout(60000);
  return page;
}
async function withInit(browser, base, h, init) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/photo-to-sketch/', { waitUntil: 'networkidle' });
  page.setDefaultTimeout(60000);
  return page;
}
const loadEngine = (page, base) => page.addScriptTag({ url: base + '/assets/js/le-art.js' }).then(() => page.waitForFunction(() => window.LE && LE.art && LE.art.open));
/* A photo-like canvas in the page: gradient, discs and noise. */
const MAKE = `(w, hh) => {
  const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, '#2a5d9f'); gr.addColorStop(0.5, '#e8c37a'); gr.addColorStop(1, '#8a3b2b');
  g.fillStyle = gr; g.fillRect(0, 0, w, hh);
  for (let i = 0; i < 60; i++) { g.fillStyle = 'hsl(' + (i * 37 % 360) + ',60%,' + (30 + i % 40) + '%)'; g.beginPath(); g.arc((i * 211) % w, (i * 137) % hh, 20 + (i * 13) % 90, 0, 7); g.fill(); }
  const d = g.getImageData(0, 0, w, hh), p = d.data; let s = 7;
  for (let i = 0; i < p.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const n = (s / 0x7fffffff - 0.5) * 24; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(d, 0, 0); return c; }`;

cases['page engine: a large photo shows a rough picture first (onRough), then the fine one; a small photo skips the rough one'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  let workers = 0; page.on('worker', () => workers++);
  await loadEngine(page, base);
  const r = await page.evaluate(async (mk) => {
    const make = eval(mk), out = { events: [] };
    const big = make(2400, 1600), t0 = performance.now();
    const t1 = performance.now(), s = await LE.art.open(big);
    out.openMs = Math.round(performance.now() - t1); out.sess = [s.width, s.height];
    const im = await s.preview({ style: 'oil' }, { size: 900, onRough: (r, full) => out.events.push(['rough', r.width, r.height, Math.round(performance.now() - t0), full.join('x')]) });
    out.events.push(['done', im.width, im.height, Math.round(performance.now() - t0)]);
    const small = await LE.art.open(make(400, 300)), ev2 = [];
    const im2 = await small.preview({ style: 'oil' }, { size: 900, onRough: () => ev2.push('rough') });
    out.small = { rough: ev2.length, w: im2.width, h: im2.height };
    s.close(); small.close();
    let sum = 0, sq = 0; for (let i = 0; i < im.data.length; i += 4) { const v = im.data[i + 1]; sum += v; sq += v * v; }
    const n = im.data.length / 4; out.sd = Math.sqrt(sq / n - (sum / n) ** 2);
    return out;
  }, MAKE);
  const ev = r.events;
  h.assert(ev.length === 2 && ev[0][0] === 'rough' && ev[1][0] === 'done', 'onRough came first, then the promise resolved: ' + JSON.stringify(ev));
  h.assert(ev[0][1] === 450 && ev[0][2] === 300 && ev[0][4] === '900x600', 'the rough picture is half of the fine one: ' + JSON.stringify(ev[0]));
  h.assert(ev[1][1] === 900 && ev[1][2] === 600, 'the fine picture is 900 x 600: ' + JSON.stringify(ev[1]));
  h.assert(ev[0][3] <= ev[1][3], 'rough time ' + ev[0][3] + ' ms is not after the fine ' + ev[1][3] + ' ms');
  h.assert(r.sd > 8, 'the picture is not flat (' + r.sd.toFixed(1) + ')');
  h.assert(r.small.rough === 0 && r.small.w === 400 && r.small.h === 300, 'a small photo has no rough pass and keeps its size: ' + JSON.stringify(r.small));
  h.assert(r.sess[0] === 2400 && r.sess[1] === 1600, 'the session remembers the photo\'s own size: ' + r.sess);
  log('preview of a 2400x1600 photo in oil: open ' + r.openMs + ' ms, rough at ' + ev[0][3] + ' ms, fine at ' + ev[1][3] + ' ms');
  h.assert(workers >= 1, 'the work ran in a Worker');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['page engine: Stop (cancel) ends a full-size render at once with code cancelled, and a later preview still works'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  await loadEngine(page, base);
  const r = await page.evaluate(async (mk) => {
    const make = eval(mk), s = await LE.art.open(make(3000, 2000)), out = {};
    const t0 = performance.now(), prog = [];
    const p = s.render({ style: 'oil' }, { onProgress: (x) => prog.push(x) });
    const settled = p.then((c) => ({ ok: true, w: c.width }), (e) => ({ ok: false, code: e.code }));
    s.cancel();
    out.res = await settled; out.ms = Math.round(performance.now() - t0);
    const t1 = performance.now();
    const im = await s.preview({ style: 'pencil' }, { size: 500 });
    out.after = { w: im.width, h: im.height, ms: Math.round(performance.now() - t1) };
    /* and a full render after a Stop starts a fresh worker and completes */
    const c = await s.render({ style: 'lineart' }, { width: 600, height: 400 });
    out.again = [c.width, c.height];
    /* a preview replaced by a newer one rejects the older with the same code */
    const a = s.preview({ style: 'oil' }, { size: 600 }).then(() => 'ok', (e) => e.code), b = s.preview({ style: 'pencil' }, { size: 600 });
    out.replaced = await a; await b;
    s.close();
    return out;
  }, MAKE);
  h.assert(r.res.ok === false && r.res.code === 'cancelled', 'the render rejected with code cancelled: ' + JSON.stringify(r.res));
  h.assert(r.ms < 2000, 'it stopped quickly: ' + r.ms + ' ms');
  h.assert(r.after.w === 500 && r.after.h === 333, 'a later preview works: ' + JSON.stringify(r.after));
  h.assert(r.again[0] === 600 && r.again[1] === 400, 'a later render works: ' + r.again);
  h.assert.equal(r.replaced, 'cancelled', 'an older preview replaced by a newer one is cancelled');
  log('cancel took ' + r.ms + ' ms; preview after Stop ' + r.after.ms + ' ms');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['page engine: with no Worker in the browser the engine draws on the page and still gives a picture'] = async ({ browser, base, h }) => {
  const page = await withInit(browser, base, h, () => { try { Object.defineProperty(window, 'Worker', { value: undefined, configurable: true, writable: true }); } catch (e) { window.Worker = undefined; } });
  let workers = 0; page.on('worker', () => workers++);
  await loadEngine(page, base);
  const r = await page.evaluate(async (mk) => {
    const make = eval(mk), out = { worker: typeof Worker };
    const s = await LE.art.open(make(1200, 800));
    const im = await s.preview({ style: 'watercolour' }, { size: 500 });
    let sum = 0, sq = 0; for (let i = 1; i < im.data.length; i += 4) { sum += im.data[i]; sq += im.data[i] * im.data[i]; }
    const n = im.data.length / 4; out.pv = { w: im.width, h: im.height, sd: Math.sqrt(sq / n - (sum / n) ** 2), a: im.data[3] };
    const c = await s.render({ style: 'cartoon' }, { width: 600, height: 400 });
    out.render = [c.width, c.height];
    const th = []; await s.thumbs(['pencil', 'oil'], 120, (id, d) => th.push(id + ':' + d.width));
    out.thumbs = th;
    s.close();
    return out;
  }, MAKE);
  h.assert.equal(r.worker, 'undefined', 'the test really removed Worker');
  h.assert(r.pv.w === 500 && r.pv.h === 333 && r.pv.a === 255 && r.pv.sd > 8, 'a picture came back: ' + JSON.stringify(r.pv));
  h.assert(r.render[0] === 600 && r.render[1] === 400, 'a full render works too: ' + r.render);
  h.assert(r.thumbs.length === 2, 'thumbnails work too: ' + r.thumbs);
  h.assert.equal(workers, 0, 'no worker was started');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['page engine: a render larger than the device limit comes back within the limit, not as an error'] = async ({ browser, base, h }) => {
  /* a phone-class device (2 GB): the engine's own limits() gives 12 million pixels */
  const page = await withInit(browser, base, h, () => { Object.defineProperty(navigator, 'deviceMemory', { value: 2, configurable: true }); });
  await loadEngine(page, base);
  const r = await page.evaluate(async (mk) => {
    const make = eval(mk), lim = LE.art.limits(), out = { lim };
    const s = await LE.art.open(make(900, 600));
    const t0 = performance.now();
    const c = await s.render({ style: 'lineart' }, { width: 6000, height: 4000 });
    out.big = { w: c.width, h: c.height, ms: Math.round(performance.now() - t0) };
    const g = c.getContext('2d'), d = g.getImageData(0, c.height - 40, 40, 40).data; let sd = 0; for (let i = 0; i < d.length; i += 4) sd += d[i] === 255 ? 1 : 0;
    out.lastRowsDrawn = d[3] === 255;
    c.width = c.height = 1;
    const c2 = await s.render({ style: 'lineart' }, { width: 3000, height: 2000, maxArea: 1e6 });
    out.capped = [c2.width, c2.height]; c2.width = c2.height = 1;
    s.close();
    return out;
  }, MAKE);
  h.assert(r.lim.small === true && r.lim.area === 12e6 && r.lim.cap === 1280, 'the device counts as small: ' + JSON.stringify(r.lim));
  h.assert(r.big.w * r.big.h <= r.lim.area && r.big.w * r.big.h > r.lim.area * 0.95, 'the canvas is at the limit, ' + r.big.w + ' x ' + r.big.h + ' for ' + r.lim.area);
  h.assert(Math.abs(r.big.w / r.big.h - 1.5) < 0.01, 'and keeps the shape: ' + r.big.w / r.big.h);
  h.assert(r.lastRowsDrawn, 'the last rows were drawn (opaque)');
  h.assert(r.capped[0] * r.capped[1] <= 1e6 && r.capped[0] * r.capped[1] > 0.95e6, 'maxArea is respected: ' + r.capped);
  log('render of a 6000x4000 request on a 2 GB device: ' + r.big.w + 'x' + r.big.h + ' in ' + r.big.ms + ' ms (lineart)');
  h.assert.noErrors(page);
  await page.context().close();
};

/* ---------------- the tool pages ---------------- */
async function toolPage(browser, base, h, url, vp) {
  const page = await h.open(browser, base, url, vp || 'desktop', { acceptDownloads: true });
  page.setDefaultTimeout(30000);
  await page.waitForFunction(() => window.LEArtPage && document.querySelector('.tw.is-ready .tw-drop'), null, { timeout: 20000 });
  page.reqs = [];
  page.on('request', (r) => page.reqs.push(r.url()));
  return page;
}
/* Before the studio's own scripts run, keep a summary of the hand-off record it is about to take. */
async function watchHandoff(page) {
  await page.addInitScript(() => {
    if (!/\/(pdf-studio|studio)\//.test(location.pathname)) return;
    window.__ho = new Promise((res) => {
      const req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = () => res(null);
      req.onsuccess = () => {
        const db = req.result, g = db.transaction('kv', 'readonly').objectStore('kv').get('handoff');
        g.onerror = () => { db.close(); res(null); };
        g.onsuccess = () => {
          const v = g.result; db.close();
          if (!v) { res(null); return; }
          const m = v.meta || {};
          res({ blob: v.blob ? { type: v.blob.type, size: v.blob.size } : null, name: m.name, from: m.from });
        };
      };
    });
  });
}
const shot = (page) => page.$eval('.tw-view canvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) >>> 0; return s + ':' + c.width + 'x' + c.height; });
/* The picture has stopped changing (a style or a slider was used and the fine picture has landed). */
async function settled(page, notThis) {
  let last = null, calm = 0;
  for (let i = 0; i < 120; i++) {
    const v = await shot(page);
    if (v === last && v !== notThis) { if (++calm >= 3) return v; } else { calm = 0; last = v; }
    await page.waitForTimeout(200);
  }
  throw new Error('the picture never settled' + (notThis ? ' on something new' : ''));
}
const photoInfo = (file) => { const i = require('./lib/harness').imageInfo(fs.readFileSync(file)); return i; };

async function toolFlow(browser, base, h, vp) {
  const page = await toolPage(browser, base, h, '/photo-to-sketch/', vp);
  await watchHandoff(page);
  const want = photoInfo(PETS);
  h.assert(want.type === 'webp' && want.w > 0, 'the fixture is a WebP: ' + JSON.stringify(want));
  /* nothing of the engine before a photo */
  const early = await page.evaluate(() => ({ art: !!(window.LE && LE.art), ui: !!(window.LE && LE.artUI), res: performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /le-art(-ui)?\.js|le-art\.css/.test(n)) }));
  h.assert(!early.art && !early.ui, 'the engine and the controls are not loaded before a photo is chosen: ' + JSON.stringify(early));
  h.assert(!early.res.some((n) => /le-art\.js|le-art-ui\.js/.test(n)), 'no request for them either: ' + early.res.join(' '));
  h.assert(await page.isHidden('.tw-work'), 'no result yet');
  await page.setInputFiles('.tw-drop input[type=file]', PETS);
  await page.waitForFunction(() => LEArtPage.state().ready, null, { timeout: 60000 });
  const st0 = await page.evaluate(() => LEArtPage.state());
  h.assert(st0.w === want.w && st0.h === want.h, 'the page knows the photo\'s size ' + st0.w + 'x' + st0.h + ' (file ' + want.w + 'x' + want.h + ')');
  h.assert(await page.isVisible('.tw-work canvas') && await page.isHidden('.tw-drop'), 'the result shows in place of the drop zone');
  h.assert(page.reqs.some((u) => /le-art\.js/.test(u)) && page.reqs.some((u) => /le-art-ui\.js/.test(u)), 'the engine and the controls loaded after the photo was chosen');
  /* thumbnails of the group's styles, made from this photo */
  await page.waitForFunction((n) => document.querySelectorAll('.art-style .art-pic.has-pic').length === n, GROUPS.sketch.length, { timeout: 60000 });
  const tiles = await page.$$eval('.art-style', (b) => b.map((x) => x.getAttribute('data-style')));
  h.assert.equal(tiles.join(), GROUPS.sketch.join(), 'the Sketch group shows its seven styles');
  const lit = await page.$$eval('.art-style canvas', (cs) => cs.map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, q = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += d[i + 1]; q += d[i + 1] * d[i + 1]; n++; } return c.width > 8 && Math.sqrt(q / n - (s / n) ** 2) > 5; }));
  h.assert(lit.every(Boolean), 'every thumbnail holds a real picture: ' + lit.join());
  h.assert.equal(await page.getAttribute('.art-tabs [aria-selected=true]', 'data-g'), 'sketch', 'opens on the Sketch tab');
  h.assert.equal(await page.getAttribute('.art-style[aria-pressed=true]', 'data-style'), 'pencil', 'pencil is the style it starts with');
  const first = await settled(page);
  /* another style, then a slider */
  await page.click('.art-style[data-style=charcoal]');
  const second = await settled(page, first);
  h.assert(second !== first, 'Charcoal draws a different picture');
  h.assert.equal((await page.evaluate(() => LEArtPage.state().options.style)), 'charcoal');
  const before = (await page.evaluate(() => LEArtPage.state().options)).strength;
  await page.fill('input[data-k=strength]', before > 60 ? '15' : '95');
  const third = await settled(page, second);
  h.assert(third !== second, 'moving Strength changes the picture');
  h.assert((await page.evaluate(() => LEArtPage.state().options.strength)) !== before, 'and the option');
  /* shuffle gives another version */
  await page.click('[data-act=shuffle]');
  const fourth = await settled(page, third);
  h.assert(fourth !== third, 'Shuffle gives another version');
  /* a style in another tab */
  await page.click('.art-tabs [data-g=painting]');
  h.assert.equal(await page.getAttribute('.art-tabs [aria-selected=true]', 'data-g'), 'painting');
  await page.click('.art-style[data-style=watercolour]');
  await settled(page, fourth);
  await page.waitForTimeout(1500);
  const art = await settled(page);
  /* hold to compare: the original, then the art again */
  await page.dispatchEvent('[data-tw-compare]', 'pointerdown');
  h.assert.equal(await page.getAttribute('[data-tw-compare]', 'aria-pressed'), 'true');
  await page.waitForTimeout(100);
  const orig = await shot(page);
  const diff = await page.evaluate(async (u) => {
    const bm = await createImageBitmap(await (await fetch(u)).blob()), cv = document.querySelector('.tw-view canvas');
    const t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, t.width, t.height);
    const a = t.getContext('2d').getImageData(0, 0, t.width, t.height).data, b = cv.getContext('2d').getImageData(0, 0, t.width, t.height).data; let s = 0;
    for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return s / (a.length / 4) / 3;
  }, '/' + path.relative(ROOT, PETS).replace(/\\/g, '/'));
  await page.dispatchEvent('[data-tw-compare]', 'pointerup');
  await page.waitForTimeout(150);
  h.assert(orig !== art && (await shot(page)) === art, 'holding shows another picture and letting go brings the art back');
  h.assert(diff < 6, 'while held the picture is the photo itself (mean difference from the photo ' + diff.toFixed(2) + ')');
  h.assert.equal(await page.getAttribute('[data-tw-compare]', 'aria-pressed'), 'false');
  /* download: the photo's full pixel size, JPG */
  const o1 = await page.evaluate(() => LEArtPage.state().options);
  const t0 = Date.now();
  const dl = await h.capture(page, () => page.click('[data-tw-dl]'), 90000);
  const ms = Date.now() - t0;
  const info = h.imageInfo(dl.buf);
  h.assert(info.type === 'jpeg' && info.w === want.w && info.h === want.h, 'a JPG at the photo\'s full size ' + want.w + 'x' + want.h + ': ' + JSON.stringify(info));
  h.assert.equal(dl.name, 'pets-003-' + o1.style + '.jpg', 'named for the photo and the style');
  const decoded = await page.evaluate(async (b64) => {
    const bm = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
    const g = c.getContext('2d'); g.drawImage(bm, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, q = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 53) { s += d[i + 1]; q += d[i + 1] * d[i + 1]; n++; }
    return { w: bm.width, h: bm.height, sd: Math.sqrt(q / n - (s / n) ** 2), mean: s / n };
  }, dl.buf.toString('base64'));
  h.assert(decoded.w === want.w && decoded.h === want.h && decoded.sd > 8 && decoded.mean > 20 && decoded.mean < 250, 'it decodes to a real picture: ' + JSON.stringify(decoded));
  h.assert((await page.textContent('[data-tw-status]')).includes('Saved to Downloads: ' + dl.name), 'says what was saved: ' + await page.textContent('[data-tw-status]'));
  h.assert(await page.isHidden('[data-tw-busy]') && !(await page.isDisabled('[data-tw-dl]')), 'the busy veil is gone and Download works again');
  /* PNG */
  await page.click('[data-tw-fmt] [data-fmt=png]');
  const png = await h.capture(page, () => page.click('[data-tw-dl]'), 90000);
  const pi = h.imageInfo(png.buf);
  h.assert(pi.type === 'png' && pi.w === want.w && pi.h === want.h && /\.png$/.test(png.name), 'a PNG at the full size: ' + png.name + ' ' + JSON.stringify(pi));
  h.assert(!page.reqs.some((u) => !u.startsWith(base)), 'nothing left this site: ' + page.reqs.filter((u) => !u.startsWith(base)).join(' '));
  h.assert(!page.reqs.some((u) => /huggingface|\.onnx(\?|$)|ort-wasm/.test(u)), 'no model was fetched');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert(!/—/.test(await page.$eval('.tw', (e) => e.innerText)), 'no em dash in the tool');
  h.assert.noErrors(page);
  /* Open in Design Studio takes the finished picture along */
  await page.click('[data-tw-fmt] [data-fmt=jpg]');
  const style = (await page.evaluate(() => LEArtPage.state().options.style));
  await Promise.all([page.waitForURL((u) => /\/studio\//.test(String(u)), { timeout: 60000 }), page.click('[data-tw-studio]')]);
  const ho = await page.evaluate(() => window.__ho);
  h.assert(ho && ho.from === 'art-page' && ho.blob && ho.blob.type === 'image/jpeg' && ho.blob.size > 5000 && ho.name === 'pets-003-' + style + '.jpg', 'the record carries the art: ' + JSON.stringify(ho));
  await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 60000 });
  const got = await page.evaluate(async () => {
    const l = LEStudio.scene.layers().find((x) => x.type === 'image'), r = await LE.project.assetRecord(l.src), bm = await createImageBitmap(r.blob);
    return { w: bm.width, h: bm.height, type: r.blob.type, art: !!l.art, panel: LEStudio.S.panel };
  });
  h.assert(got.w === want.w && got.h === want.h, 'the studio has the picture at the photo\'s full size: ' + JSON.stringify(got));
  log(vp + ': full-size JPG of ' + want.w + 'x' + want.h + ' downloaded in ' + ms + ' ms; studio opened on panel ' + got.panel);
  await page.context().close();
}
for (const vp of ['desktop', 'phone']) {
  cases['tool page: /photo-to-sketch/ end to end, from a photo to a full-size download and the studio (' + vp + ')'] = ({ browser, base, h }) => toolFlow(browser, base, h, vp);
}

cases['tool page: /photo-to-painting/ opens on Painting and /photo-to-cartoon/ on More styles, each with thumbnails'] = async ({ browser, base, h }) => {
  for (const [url, group, tab] of [['/photo-to-painting/', 'painting', 'Painting'], ['/photo-to-cartoon/', 'more', 'More styles']]) {
    const page = await toolPage(browser, base, h, url);
    h.assert(!(await page.evaluate(() => !!(window.LE && (LE.art || LE.artUI)))), url + ': nothing of the engine yet');
    await page.setInputFiles('.tw-drop input[type=file]', PORTRAIT);
    await page.waitForFunction(() => LEArtPage.state().ready, null, { timeout: 60000 });
    h.assert.equal((await page.textContent('.art-tabs [aria-selected=true]')).trim(), tab, url + ' opens on ' + tab);
    await page.waitForFunction((n) => document.querySelectorAll('.art-style .art-pic.has-pic').length === n, GROUPS[group].length, { timeout: 60000 });
    const tiles = await page.$$eval('.art-style', (b) => b.map((x) => x.getAttribute('data-style')));
    h.assert.equal(tiles.join(), GROUPS[group].join(), url + ' shows the ' + group + ' styles');
    const o = await page.evaluate(() => LEArtPage.state().options);
    h.assert(GROUPS[group].includes(o.style), url + ' starts on a style of its group: ' + o.style);
    /* a style of another group is still one tab away */
    const other = group === 'painting' ? 'sketch' : 'painting';
    await page.click('.art-tabs [data-g=' + other + ']');
    await page.waitForFunction((n) => document.querySelectorAll('.art-style .art-pic.has-pic').length === n, GROUPS[other].length, { timeout: 60000 });
    h.assert(await h.noOverflow(page), url + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['tool page: "Another photo" goes back to the drop zone, and a file that is not a picture is turned away kindly'] = async ({ browser, base, h }) => {
  const page = await toolPage(browser, base, h, '/photo-to-sketch/');
  const txt = path.join(require('os').tmpdir(), 'photo-art-not-a-picture.txt');
  fs.writeFileSync(txt, 'hello');
  await page.setInputFiles('.tw-drop input[type=file]', txt);
  await page.waitForTimeout(400);
  h.assert(await page.isVisible('.tw-drop') && await page.isHidden('.tw-work'), 'still on the drop zone');
  h.assert(/not a photo/i.test(await page.textContent('.tw-err[role=alert]')), 'it says so');
  await page.setInputFiles('.tw-drop input[type=file]', PETS);
  await page.waitForFunction(() => LEArtPage.state().ready, null, { timeout: 60000 });
  await page.evaluate(() => { document.querySelector('[data-tw-new]').addEventListener('click', () => {}, { once: true }); });
  h.assert(await page.isVisible('[data-tw-new]'), 'Another photo is there');
  h.assert(await page.isVisible('[data-tw-studio]'), 'Open in Design Studio is there');
  h.assert(await page.isHidden('[data-tw-many]'), 'the several-photos row is hidden for one photo');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['tool page: several photos offer "Convert them all" with the chosen style, one file each'] = async ({ browser, base, h }) => {
  const page = await toolPage(browser, base, h, '/photo-to-sketch/');
  await page.setInputFiles('.tw-drop input[type=file]', [PETS, PORTRAIT]);
  await page.waitForFunction(() => LEArtPage.state().ready, null, { timeout: 60000 });
  h.assert(await page.isVisible('[data-tw-all]') && /2 photos/.test(await page.textContent('[data-tw-many-t]')), 'the row for several photos shows: ' + await page.textContent('[data-tw-many-t]'));
  const names = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await page.click('[data-tw-all]');
  await page.waitForFunction(() => /Saved 2 pictures/.test(document.querySelector('[data-tw-status]').textContent), null, { timeout: 120000 });
  await page.waitForTimeout(300);
  const style = await page.evaluate(() => LEArtPage.state().options.style);
  h.assert.equal(names.slice().sort().join(), ['pets-003-' + style + '.jpg', 'portrait-lifestyle-010-' + style + '.jpg'].sort().join(), 'one file for each photo, in the same style');
  h.assert.noErrors(page);
  await page.context().close();
};

/* ---------------- the studio panel ---------------- */
async function studioWith(browser, base, h, vp, file) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 0);
  await h.settle(page);
  await h.addPhoto(page, file || PETS);
  await h.need(page, ['art']);
  const l = (await h.doc(page)).layers.find((x) => x.type === 'image');
  await h.select(page, [l.id]);
  await h.openPanel(page, 'art');
  await panelReady(page);
  return { page, layer: l };
}
const panelReady = (page) => page.waitForFunction(() => { const s = document.querySelector('.sart-status'); return s && /px, the size of your photo/.test(s.textContent) && document.querySelectorAll('.art-style .art-pic.has-pic').length > 0; }, null, { timeout: 25000 });
const artLayer = async (h, page) => (await h.doc(page)).layers.find((l) => l.type === 'image');
const picSize = (page, id) => page.evaluate(async (i) => {
  const r = await LE.project.assetRecord(i);
  if (!r || !r.blob) return null;
  const bm = await createImageBitmap(r.blob); const o = { w: bm.width, h: bm.height, type: r.blob.type, size: r.blob.size }; bm.close(); return o;
}, id);
const applied = (page) => page.waitForFunction(() => LEStudio.scene.layers().some((l) => l.art) && !!document.querySelector('.sart-back'), null, { timeout: 40000 });
const label = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());

cases['studio: Use this makes art at the photo\'s size, keeps the photo, and undo, redo and Back to the photo move between them'] = async ({ browser, base, h }) => {
  const { page, layer } = await studioWith(browser, base, h, 'desktop');
  const origSize = await picSize(page, layer.src);
  h.assert(origSize && origSize.w > 0, 'the photo is stored: ' + JSON.stringify(origSize));
  /* give the layer a crop first: applying must not touch it */
  await page.evaluate((id) => LEStudio.scene.update(id, { crop: { x: 0.1, y: 0.2, w: 0.6, h: 0.5 } }), layer.id);
  const crop0 = (await artLayer(h, page)).crop;
  h.assert(crop0.w === 0.6 && crop0.x === 0.1, 'the crop was set: ' + JSON.stringify(crop0));
  h.assert.equal(await label(page, '.sart-use'), 'Use this');
  h.assert.equal(await page.getAttribute('.sart-use', 'class').then((c) => /sart-use/.test(c)), true);
  h.assert(await page.isEnabled('.sart-use') && await page.isVisible('.sart-dl') && await page.isVisible('.sart-hold'), 'the buttons of the panel');
  /* choose charcoal and a strength, so the record is not the default */
  await page.click('.art-style[data-style=charcoal]');
  await page.fill('input[data-k=strength]', '72');
  await page.waitForTimeout(600);
  const edits0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  await page.click('.sart-use');
  await applied(page);
  const d1 = await artLayer(h, page);
  h.assert(d1.art && d1.art.orig === layer.src && d1.art.v === 1, 'art.orig is the photo that was there: ' + JSON.stringify(d1.art) + ' vs ' + layer.src);
  h.assert(d1.art.style === 'charcoal' && d1.art.strength === 72, 'the record keeps the chosen style and strength: ' + JSON.stringify(d1.art));
  h.assert(d1.src && d1.src !== layer.src, 'the layer shows a new picture');
  const artSize = await picSize(page, d1.src), keep = await picSize(page, d1.art.orig);
  h.assert(artSize.w === origSize.w && artSize.h === origSize.h, 'the art has the photo\'s pixel size: ' + JSON.stringify(artSize) + ' vs ' + JSON.stringify(origSize));
  h.assert(keep && keep.size === origSize.size, 'the photo itself is kept untouched');
  h.assert(JSON.stringify(d1.crop) === JSON.stringify(crop0), 'the crop is unchanged by applying: ' + JSON.stringify(d1.crop));
  h.assert(d1.x === layer.x && d1.y === layer.y && d1.w === layer.w && d1.h === layer.h, 'the layer keeps its place and size');
  h.assert((await page.evaluate(() => LEStudio.scene._hist.undo.length)) === edits0 + 1, 'one step in the history');
  h.assert.equal(await label(page, '.sart-use'), 'Update the art', 'the button now says Update the art');
  h.assert(await page.isDisabled('.sart-use'), 'and is off until something changes');
  h.assert(await page.isVisible('.sart-back') && /Back to the photo/.test(await label(page, '.sart-back')), 'Back to the photo is offered');
  /* undo restores the photo */
  await page.evaluate(() => LEStudio.cmd('undo'));
  let d2 = await artLayer(h, page);
  h.assert(d2.src === layer.src && !d2.art, 'one undo brings the photo back: ' + JSON.stringify({ src: d2.src, art: d2.art }));
  h.assert(JSON.stringify(d2.crop) === JSON.stringify(crop0), 'with its crop');
  await page.evaluate(() => LEStudio.cmd('redo'));
  d2 = await artLayer(h, page);
  h.assert(d2.src === d1.src && d2.art && d2.art.orig === layer.src && d2.art.style === 'charcoal', 'redo puts the art back: ' + JSON.stringify(d2.art));
  /* Back to the photo */
  await page.waitForSelector('.sart-back');
  await page.click('.sart-back');
  d2 = await artLayer(h, page);
  h.assert(d2.src === layer.src && !d2.art, 'Back to the photo puts art.orig back and drops the record: ' + JSON.stringify({ src: d2.src, art: d2.art }));
  h.assert(JSON.stringify(d2.crop) === JSON.stringify(crop0), 'crop still the same');
  await page.waitForFunction(() => !document.querySelector('.sart-back'), null, { timeout: 10000 });
  h.assert.equal(await label(page, '.sart-use'), 'Use this', 'the panel is for a photo again');
  await page.evaluate(() => LEStudio.cmd('undo'));
  d2 = await artLayer(h, page);
  h.assert(d2.art && d2.src === d1.src, 'undo of Back to the photo brings the art back');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: Edit again shows the saved settings, Update the art waits for a change, and the photo stays the same one'] = async ({ browser, base, h }) => {
  const { page, layer } = await studioWith(browser, base, h, 'desktop');

  await page.click('.art-tabs [data-g=painting]');

  await page.click('.art-style[data-style=gouache]');

  await page.fill('input[data-k=detail]', '33');
  await page.waitForTimeout(500);

  await page.click('.sart-use');

  await applied(page);
  const d1 = await artLayer(h, page);
  /* close the panel, select something else and come back */
  await page.evaluate(() => { LEStudio.closePanel(); LEStudio.scene.select([]); });
  await page.waitForTimeout(300);
  await h.select(page, [d1.id]);

  await h.openPanel(page, 'art');

  await panelReady(page);
  h.assert.equal(await label(page, '.sart-use'), 'Update the art', 'opened on art: Update the art');
  h.assert(await page.isDisabled('.sart-use'), 'nothing changed yet, so it is off');
  h.assert.equal(await page.getAttribute('.art-style[aria-pressed=true]', 'data-style'), 'gouache', 'the saved style is shown');
  h.assert.equal(await page.inputValue('input[data-k=detail]'), '33', 'the saved Detail is shown');
  h.assert.equal(await page.getAttribute('.art-tabs [aria-selected=true]', 'data-g'), 'painting', 'on the right tab');
  h.assert(await page.isVisible('.sart-back'), 'Back to the photo is there');
  /* the preview is drawn from the photo, not from the art: its size is the photo's */
  h.assert(/\d[\d,]* × \d[\d,]* px, the size of your photo/.test(await page.textContent('.sart-status')), 'status: ' + await page.textContent('.sart-status'));

  await page.fill('input[data-k=strength]', '88');

  await page.waitForFunction(() => !document.querySelector('.sart-use').disabled, null, { timeout: 10000 });
  await page.waitForTimeout(500);

  await page.click('.sart-use');

  await page.waitForFunction((src) => { const l = LEStudio.scene.layers().find((x) => x.art); return l && l.src !== src && l.art.strength === 88; }, d1.src, { timeout: 90000 });
  const d2 = await artLayer(h, page);
  h.assert(d2.art.orig === layer.src && d2.art.style === 'gouache' && d2.art.detail === 33 && d2.art.strength === 88, 'updated record, same photo behind it: ' + JSON.stringify(d2.art) + ' photo ' + layer.src);
  h.assert(d2.art.orig !== d1.src, 'the photo is not the earlier art');
  const a = await picSize(page, d2.src), b = await picSize(page, layer.src);
  h.assert(a.w === b.w && a.h === b.h, 'still the photo\'s size');

  await page.waitForFunction(() => document.querySelector('.sart-use') && document.querySelector('.sart-use').disabled, null, { timeout: 10000 });
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: the art, its record and the photo behind it survive save and reload'] = async ({ browser, base, h }) => {
  const { page, layer } = await studioWith(browser, base, h, 'desktop');
  await page.click('.art-style[data-style=ink]');
  await page.waitForTimeout(500);
  await page.click('.sart-use');
  await applied(page);
  const d1 = await artLayer(h, page);
  const saved = await h.savedProjects(page);
  h.assert(saved.length >= 1, 'saved');
  const pid = await page.evaluate(() => LEStudio.S.project.id);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction((i) => window.LEStudio && LEStudio.S.project && LEStudio.S.project.id === i && LEStudio.scene.layers().length === 1, pid, { timeout: 30000 });
  const d2 = await artLayer(h, page);
  h.assert(d2.src === d1.src && JSON.stringify(d2.art) === JSON.stringify(d1.art), 'the record came back: ' + JSON.stringify(d2.art));
  const a = await picSize(page, d2.src), b = await picSize(page, d2.art.orig);
  h.assert(a && b && a.w === b.w && a.h === b.h && b.type === 'image/webp', 'both pictures are in storage: ' + JSON.stringify([a, b]));
  /* and the panel still edits it */
  await h.select(page, [d2.id]);
  await h.need(page, ['art']);
  await h.openPanel(page, 'art');
  await panelReady(page);
  h.assert.equal(await label(page, '.sart-use'), 'Update the art');
  h.assert.equal(await page.getAttribute('.art-style[aria-pressed=true]', 'data-style'), 'ink');
  await page.click('.sart-back');
  const d3 = await artLayer(h, page);
  h.assert(!d3.art && d3.src === layer.src, 'Back to the photo after a reload still reaches the photo: ' + JSON.stringify(d3.art));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: a design file (.jedesign.json) keeps the art and its photo, and a second pass writes the same'] = async ({ browser, base, h }) => {
  const { page, layer } = await studioWith(browser, base, h, 'desktop');
  await page.click('.art-style[data-style=hatch]');
  await page.fill('input[data-k=detail]', '41');
  await page.waitForTimeout(500);
  await page.click('.sart-use');
  await applied(page);
  const d1 = await artLayer(h, page);
  const r = await page.evaluate(async () => {
    LEStudio.syncProject();
    await LE.modules.need('design');
    const e1 = await LE.design.exportText(LEStudio.S.project, { images: 'embed' }), a = await LE.design.parse(e1.text);
    const e2 = await LE.design.exportText(a.project, { images: 'embed', blobs: a.assets }), b = await LE.design.parse(e2.text);
    const info = (res) => { const l = res.project.pages[0].layers.find((x) => x.type === 'image'); return { ok: res.ok, errors: res.errors, warnings: (res.warnings || []).map((w) => w.code || w.message), src: l && l.src, art: l && l.art, haveSrc: !!(l && res.assets && res.assets[l.src]), haveOrig: !!(l && l.art && res.assets && res.assets[l.art.orig]) }; };
    const raw = JSON.parse(e1.text).pages[0].layers.find((x) => x.type === 'image');
    return { text: e1.text.length, raw: { keys: Object.keys(raw.art || {}).sort(), style: raw.art && raw.art.style, orig: String(raw.art && raw.art.orig).slice(0, 10), src: String(raw.src).slice(0, 10) }, a: info(a), b: info(b), same: e1.text.replace(/"id": "[^"]*"/g, '') === e2.text.replace(/"id": "[^"]*"/g, '') };
  });
  h.assert(r.a.ok && !r.a.errors.length, 'the file reads clean: ' + JSON.stringify(r.a.errors));
  h.assert(r.raw.style === 'hatch' && /^data:/.test(r.raw.orig) && /^data:/.test(r.raw.src) && !r.raw.keys.includes('v'), 'the file holds the art record with the photo next to it, no internal version: ' + JSON.stringify(r.raw));
  h.assert(r.a.art && r.a.art.style === 'hatch' && r.a.art.detail === 41 && /^[a-f0-9]{64}$/.test(r.a.art.orig), 'read back: ' + JSON.stringify(r.a.art));
  h.assert(r.a.art.orig === layer.src, 'the photo comes back as the same photo (same bytes, same id): ' + r.a.art.orig + ' vs ' + layer.src);
  h.assert(r.a.src === d1.src, 'and the art as the same picture');
  h.assert(r.a.haveSrc && r.a.haveOrig, 'both pictures travel with the file');
  h.assert(r.b.art && r.b.art.orig === r.a.art.orig && r.b.src === r.a.src, 'writing it again keeps both: ' + JSON.stringify(r.b.art));
  /* without the photo (template links) the art is dropped and the picture stays */
  const lite = await page.evaluate(async () => {
    const e = await LE.design.exportText(LEStudio.S.project, { images: 'embed' }), j = JSON.parse(e.text);
    j.pages[0].layers.find((x) => x.type === 'image').art.orig = 'assets/nowhere.png';
    const res = await LE.design.parse(JSON.stringify(j), { resolve: () => null });
    const l = res.project.pages[0].layers.find((x) => x.type === 'image');
    return { art: l && l.art, warn: (res.warnings || []).map((w) => w.code) };
  });
  h.assert(!lite.art, 'an art record whose photo is missing is dropped: ' + JSON.stringify(lite));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: a .jepack backup keeps the art and the photo, opened in a fresh browser'] = async ({ browser, base, h }) => {
  const { page, layer } = await studioWith(browser, base, h, 'desktop');
  await page.click('.art-style[data-style=pencil]');
  await page.fill('input[data-k=strength]', '64');
  await page.waitForTimeout(500);
  await page.click('.sart-use');
  await applied(page);
  const d1 = await artLayer(h, page);
  await page.evaluate(() => LEStudio.saveNow());
  const f = await h.capture(page, () => page.evaluate(() => LEStudio.exportProject()));
  h.assert(/\.jepack$/.test(f.name) && f.size > 20000, 'a pack: ' + f.name + ' ' + f.size);
  await page.context().close();
  /* a fresh browser profile: nothing in its storage, so every picture must come out of the file */
  const fresh = await h.open(browser, base, '/studio/', 'desktop', { acceptDownloads: true });
  fresh.setDefaultTimeout(30000);
  await fresh.waitForFunction(() => window.LEStudio && LEStudio.scene);
  await fresh.evaluate(async (b) => { await LEStudio.importProject(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'art.jepack')); }, f.buf.toString('base64'));
  await fresh.waitForFunction(() => LEStudio.scene.layers().some((l) => l.type === 'image' && l.art), null, { timeout: 30000 });
  const d2 = await artLayer(h, fresh);
  h.assert(d2.art && d2.art.orig === d1.art.orig && d2.art.style === 'pencil' && d2.art.strength === 64 && d2.src === d1.src, 'the record and both ids came through: ' + JSON.stringify(d2.art));
  const a = await picSize(fresh, d2.src), b = await picSize(fresh, d2.art.orig);
  h.assert(a && b && a.w === b.w && a.h === b.h && a.type === 'image/jpeg' && b.type === 'image/webp', 'both pictures are in the new browser: ' + JSON.stringify([a, b]));
  await h.need(fresh, ['art']);
  await h.select(fresh, [d2.id]);
  await h.openPanel(fresh, 'art');
  await panelReady(fresh);
  h.assert.equal(await label(fresh, '.sart-use'), 'Update the art');
  h.assert.noErrors(fresh);
  await fresh.context().close();
  h.assert(layer.src === d1.art.orig, 'sanity: orig is the first photo');
};

cases['studio: with no photo selected the panel offers to choose one, and picking a photo from the list opens it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 0);
  await h.settle(page);
  await h.need(page, ['art']);
  await h.openPanel(page, 'art');
  h.assert(await page.isVisible('.sart-empty') && /Choose a photo to turn into art/.test(await page.textContent('.sart-empty')), 'asks for a photo');
  await page.evaluate(() => LEStudio.closePanel());
  await h.addPhoto(page, PETS);
  await h.addPhoto(page, PORTRAIT);
  await h.select(page, []);
  await h.openPanel(page, 'art');
  h.assert.equal(await page.locator('.sart-photo').count(), 2, 'both photos of the design are listed');
  await page.waitForSelector('.sart-photo');
  await page.click('.sart-photo');
  await panelReady(page);
  h.assert(await page.isVisible('.sart-use') && /Use this/.test(await label(page, '.sart-use')), 'the editor opened for that photo');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: ?tool=sketch, ?tool=painting and ?tool=cartoon open the panel on their own group'] = async ({ browser, base, h }) => {
  for (const [tool, tab] of [['sketch', 'sketch'], ['painting', 'painting'], ['cartoon', 'more']]) {
    const page = await h.open(browser, base, '/studio/?tool=' + tool, 'desktop');
    page.setDefaultTimeout(30000);
    await page.waitForFunction(() => window.LEStudio && LEStudio.scene);
    await page.waitForTimeout(800);
    const panel = await page.evaluate(() => LEStudio.S.panel);
    h.assert.equal(panel, 'art', '?tool=' + tool + ' opens the art panel (got ' + panel + ')');
    h.assert(await page.isVisible('#sx-panel-body'), '?tool=' + tool + ' draws the panel: ' + (await page.textContent('#sx-panel-body')).slice(0, 120));
    h.assert.noErrors(page);
    await page.context().close();
    void tab;
  }
};

cases['studio: on a phone the panel is a bottom drawer, its buttons are reachable and Use this works'] = async ({ browser, base, h }) => {
  const { page, layer } = await studioWith(browser, base, h, 'phone');
  const r = await page.evaluate(() => {
    const p = document.getElementById('sx-panel'), pr = p.getBoundingClientRect(), box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    return { cls: p.className, pr: { t: pr.top, b: pr.bottom, w: pr.width }, vw: innerWidth, vh: innerHeight, use: box('.sart-use'), dl: box('.sart-dl'), cv: box('.sart canvas'), tabs: box('.art-tabs'), sheet: LEStudio.S.sheet };
  });
  h.assert(/le-sheet/.test(r.cls) && r.pr.w <= r.vw + 1 && r.pr.b <= r.vh + 1 && r.pr.t > 60, 'the panel is a drawer at the bottom: ' + JSON.stringify(r.pr) + ' ' + r.cls);
  h.assert(r.use && r.use.t >= r.pr.t && r.use.b <= r.vh && r.use.l >= 0 && r.use.r <= r.vw && r.use.h >= 36, 'Use this is on screen and a finger can hit it: ' + JSON.stringify(r.use));
  h.assert(r.dl && r.dl.l >= 0 && r.dl.r <= r.vw && r.dl.h >= 36, 'Download picture is on screen: ' + JSON.stringify(r.dl));
  h.assert(r.cv && r.cv.w > 150, 'the picture shows: ' + JSON.stringify(r.cv));
  /* reach the controls by scrolling the drawer and use them */
  await page.locator('.art-style[data-style=charcoal]').scrollIntoViewIfNeeded();
  await page.locator('.art-style[data-style=charcoal]').tap();
  h.assert.equal(await page.getAttribute('.art-style[aria-pressed=true]', 'data-style'), 'charcoal');
  await page.locator('input[data-k=strength]').scrollIntoViewIfNeeded();
  const box = await page.locator('input[data-k=strength]').boundingBox();
  h.assert(box && box.x >= 0 && box.x + box.width <= r.vw && box.height >= 20, 'the Strength slider is inside the screen: ' + JSON.stringify(box));
  await page.locator('input[data-k=strength]').fill('30');
  await page.locator('[data-act=shuffle]').scrollIntoViewIfNeeded();
  await page.locator('[data-act=shuffle]').tap();
  await page.waitForTimeout(600);
  await page.locator('.sart-use').tap();
  await applied(page);
  const d = await artLayer(h, page);
  h.assert(d.art && d.art.orig === layer.src && d.art.style === 'charcoal' && d.art.strength === 30, 'applied from the phone drawer: ' + JSON.stringify(d.art));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;
