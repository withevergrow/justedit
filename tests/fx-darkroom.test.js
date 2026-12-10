'use strict';
/* Effect pack "darkroom" (assets/js/fx/le-fx-darkroom.js).
   tone-equalizer: every picture is synthetic float data in linear light with a known truth, so brightness is measured in EV.
   film-negative: a negative is made from a known positive by the film model, so inverting it must give the positive back.
   hot-pixels: single bright points on a textured field go; a 5 x 5 star and the texture stay. */
const fx = require('./lib/fx');

const cases = {};
const png = (url) => Buffer.from(url.split(',')[1], 'base64');

/* In-page helpers. */
const PREP = `
  window.__h = function (x, y) { var n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return ((n >>> 0) % 2001) / 1000 - 1; };   /* -1 .. 1 */
  /* a dark half (left, mean evL) and a bright half (right, mean evR), each with fine texture of +-amp; grey */
  window.__split = function (w, h, evL, evR, amp) {
    var d = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var v = Math.pow(2, x < w / 2 ? evL : evR) * (1 + amp * __h(x, y)), o = (y * w + x) * 3; d[o] = d[o + 1] = d[o + 2] = v; }
    return { data: d, width: w, height: h, channels: 3, space: 'linear' };
  };
  /* a smooth ramp in EV from ev0 (left) to ev1 (right), the same on every row */
  window.__ramp = function (w, h, ev0, ev1) {
    var d = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var v = Math.pow(2, ev0 + (ev1 - ev0) * x / (w - 1)), o = (y * w + x) * 3; d[o] = d[o + 1] = d[o + 2] = v; }
    return { data: d, width: w, height: h, channels: 3, space: 'linear' };
  };
  /* a scene with a soft light falloff, a hard edge, colour and texture, for tiles */
  window.__scene = function (w, h) {
    var d = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var ev = -7 + 6 * (0.5 + 0.5 * Math.sin(x / w * 4.3 + 0.5) * Math.cos(y / h * 3.1 - 0.3)) + (x > w * 0.62 && y < h * 0.55 ? 1.5 : 0);
      var v = Math.pow(2, ev) * (1 + 0.15 * __h(x, y)), o = (y * w + x) * 3; d[o] = v * 1.1; d[o + 1] = v; d[o + 2] = v * (0.6 + 0.4 * y / h);
    }
    return { data: d, width: w, height: h, channels: 3, space: 'linear' };
  };
  window.__lin = function (c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  /* mean and standard deviation of linear luminance inside a rectangle of a canvas */
  window.__stat = function (canvas, x0, y0, x1, y1) {
    var d = canvas.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data, s = 0, s2 = 0, n = d.length / 4;
    for (var i = 0; i < d.length; i += 4) { var v = 0.2126 * __lin(d[i]) + 0.7152 * __lin(d[i + 1]) + 0.0722 * __lin(d[i + 2]); s += v; s2 += v * v; }
    var m = s / n; return { mean: m, std: Math.sqrt(Math.max(0, s2 / n - m * m)), cv: Math.sqrt(Math.max(0, s2 / n - m * m)) / m };
  };
  /* mean display value of every column (rows are alike, so dithering averages out) */
  window.__cols = function (canvas) {
    var w = canvas.width, h = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, w, h).data, out = [];
    for (var x = 0; x < w; x++) { var s = 0; for (var y = 0; y < h; y++) s += d[(y * w + x) * 4 + 1]; out.push(s / h); }
    return out;
  };
  window.__te = function (p) { return [{ type: 'tone-equalizer', p: p || {} }]; };
`;
async function page(browser, base, opts) {
  const pg = await fx.page(browser, base, opts);
  await pg.evaluate(PREP);
  return pg;
}

cases['tone equalizer: registered in Light after tone mapping, described for the workspace and agents, actions listed'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const FX = window.LE.fx, d = FX.describe('tone-equalizer'), tm = FX.describe('develop.tonemap');
    return { d, json: JSON.stringify(d).length, tmOrder: tm.ui.order, actions: FX.actions.list().filter((a) => a.id.indexOf('tone-equalizer.') === 0), defaults: FX.defaults('tone-equalizer'),
      index: FX.describe().filter((e) => e.id === 'tone-equalizer')[0], split: FX.sources.split([{ type: 'develop.basic', p: {} }, { type: 'tone-equalizer', p: {} }, { type: 'develop.tonemap', p: {} }]).dev.map((e) => e.type),
      injected: FX.sources.inject([{ type: 'tone-equalizer', p: { b2: 1 } }], { extent: 5000 })[0].p };
  });
  const d = r.d;
  h.assert(d && d.name === 'Tone equalizer' && d.group === 'light' && d.space === 'linear' && d.ui.section === 'Light', 'registration');
  h.assert(d.ui.order > r.tmOrder, 'listed after develop.tonemap');
  h.assert(r.json < 12000 && JSON.stringify(r.index).length <= 260, 'description sizes: ' + r.json);
  const labels = [];
  d.ui.controls.forEach((c) => {
    if (typeof c === 'string') { h.assert(d.params[c], 'control ' + c); labels.push(d.params[c].label); }
    else if (c.action) h.assert(r.actions.some((a) => a.id === c.action) && c.label, 'action ' + c.action);
    else h.assert(c.heading || d.params[c.param], 'control ' + JSON.stringify(c));
  });
  h.assert(d.ui.controls[0].action === 'tone-equalizer.auto' && d.ui.controls[0].label === 'Fit mask to photo', 'the fit button comes first');
  h.assert.equal(d.ui.controls.filter((c) => c.action).map((c) => c.label).join('|'), 'Fit mask to photo|Compress shadows and highlights|Lift shadows|Recover highlights');
  h.assert.equal(labels.slice(0, 9).join('|'), '-8 EV|-7 EV|-6 EV|-5 EV|-4 EV|-3 EV|-2 EV|-1 EV|0 EV');
  h.assert(d.ui.controls.some((c) => c.heading === 'Mask settings'), 'mask settings heading');
  for (let i = 0; i < 9; i++) { const q = d.params['b' + i]; h.assert(q.min === -2 && q.max === 2 && q.step === 0.01 && q.default === 0, 'band b' + i); }
  h.assert(d.params.detail.default === 'eigf' && d.params.detail.options.map((o) => o.value).sort().join() === 'eigf,guided,none', 'detail choice');
  h.assert(d.params.radius.min === 0.5 && d.params.radius.max === 10 && d.params.radius.default === 2 && d.params.maskContrast.default === 1 && d.params.quantize.default === 0 && d.params.extent.ui.hidden, 'mask parameters');
  h.assert(!/[–—]/.test(JSON.stringify(d)), 'no dashes in wording');
  const tips = d.agent.tips.join(' ');
  h.assert(d.agent.summary.length > 80 && /backlit portrait/i.test(tips) && /interior with bright windows/i.test(tips) && /landscape with bright sky/i.test(tips) && d.agent.example.type === 'tone-equalizer', 'agent block');
  h.assert.equal(r.split.join(), 'develop.tonemap,tone-equalizer,develop.basic', 'source stage order on a RAW layer');
  h.assert(r.injected.extent === 5000 && r.injected.b2 === 1, 'a RAW layer injects its long side');
  h.assert.noErrors(pg);
};

cases['tone equalizer: defaults change nothing (card, float source, every mask kind)'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const none = await fx.render(pg, { card: [256, 192] });
  for (const p of [{}, { detail: 'guided', radius: 6, feather: 90 }, { detail: 'none', maskExposure: 2, maskContrast: 3, quantize: 1, smoothing: 0 }]) {
    const one = await fx.render(pg, { card: [256, 192], fx: [{ type: 'tone-equalizer', p }] });
    await fx.same(pg, none, one, 'neutral with ' + JSON.stringify(p), { max: 0, over: 0 });
  }
  const r = await pg.evaluate(() => {
    const src = __scene(160, 96), a = LE.fx.apply(src, { fx: [] }).toDataURL('image/png'), b = LE.fx.apply(src, { fx: __te({}) }).toDataURL('image/png');
    return { a, b, radius: LE.fx.get('tone-equalizer').radius(LE.fx.defaults('tone-equalizer'), 1, { w: 160, h: 96 }), curve: LE.fx.darkroom.toneEqualizer.curve(LE.fx.defaults('tone-equalizer')) };
  });
  await fx.same(pg, png(r.a), png(r.b), 'float source at default', { max: 0, over: 0 });
  h.assert(r.radius === 0 && r.curve === null, 'no reach and no curve when neutral');
  h.assert.noErrors(pg);
};

cases['tone equalizer: the gain curve passes through the bands, is smooth, and constant bands give a constant'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const T = LE.fx.darkroom.toneEqualizer, D = LE.fx.defaults('tone-equalizer'), at = (c, ev) => c[Math.round((ev + 8) * 32)];
    const one = T.curve(Object.assign({}, D, { b2: 1 }), { guard: false }), mild = T.curve(Object.assign({}, D, { b2: 0.5 })), flat = T.curve(Object.assign({}, D, { b0: 0.7, b1: 0.7, b2: 0.7, b3: 0.7, b4: 0.7, b5: 0.7, b6: 0.7, b7: 0.7, b8: 0.7 }));
    const out = { nodes: [], flat: [Math.min.apply(null, flat), Math.max.apply(null, flat)], n: one.length, step: 0, presets: {}, mild: at(mild, -6), low: Math.min.apply(null, one) };
    for (let i = 0; i < 9; i++) out.nodes.push(at(one, i - 8));
    for (let i = 1; i < one.length; i++) out.step = Math.max(out.step, Math.abs(one[i] - one[i - 1]));
    for (const s of [0, 50, 100]) { const c = T.curve(Object.assign({}, D, { b2: 1, smoothing: s }), { guard: false }); out['s' + s] = [at(c, -6), at(c, -5.5), at(c, -5)]; }
    Object.keys(T.presets).forEach((k) => { const p = Object.assign({}, D); T.presets[k].forEach((v, i) => { p['b' + i] = v; }); const c = T.curve(p), raw = T.curve(p, { guard: false }); let d = 0; for (let i = 0; i < c.length; i++) d = Math.max(d, Math.abs(c[i] - raw[i])); out.presets[k] = { nodes: T.presets[k].map((v, i) => Math.abs(at(c, i - 8) - v)), guard: d }; });
    return out;
  });
  h.assert.equal(r.n, 257);
  r.nodes.forEach((v, i) => h.assert(Math.abs(v - (i === 2 ? 1 : 0)) < 0.01, 'gain at band ' + i + ': ' + v));
  h.assert(Math.abs(r.mild - 0.5) < 0.01 && r.low > -0.2, 'half a stop on one band is left alone by the safeguard; overshoot stays small: ' + r.mild + ', ' + r.low);
  h.assert(r.step < 0.06, 'smooth: largest step between table entries ' + r.step);
  h.assert(Math.abs(r.flat[0] - 0.7) < 1e-3 && Math.abs(r.flat[1] - 0.7) < 1e-3, 'equal bands give one gain everywhere: ' + r.flat);
  h.assert(r.s0[1] < r.s50[1] - 0.05 && Math.abs(r.s100[1] - r.s50[1]) > 0.005 && Math.abs(r.s100[0] - 1) < 0.01 && Math.abs(r.s0[2]) < 0.01, 'smoothing changes the curve between the bands, not at them: ' + JSON.stringify([r.s0, r.s50, r.s100]));
  Object.keys(r.presets).forEach((k) => { h.assert(Math.max.apply(null, r.presets[k].nodes) < 0.01, k + ' preset is reproduced at the bands'); h.assert(r.presets[k].guard < 1e-6, k + ' preset does not need the safeguard'); });
  h.assert.noErrors(pg);
};

cases['tone equalizer: raising the -6 EV band lifts the dark half by that much, leaves the bright half, keeps local contrast'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const w = 256, hh = 128, src = __split(w, hh, -6, -1, 0.25), out = {};
    const base = LE.fx.apply(src, { fx: [] });
    const m = (c) => ({ dark: __stat(c, 8, 8, w / 2 - 16, hh - 8), bright: __stat(c, w / 2 + 16, 8, w - 8, hh - 8), darkAll: __stat(c, 0, 0, w / 2, hh), brightAll: __stat(c, w / 2, 0, w, hh) });
    out.base = m(base);
    const set = { eigf: { b2: 1, extent: 256 }, guided: { b2: 1, extent: 256, detail: 'guided' }, wide: { b2: 1 }, half: { b2: 0.5, extent: 256 }, none: { b2: 1, detail: 'none' }, quant: { b2: 1, extent: 256, quantize: 1 } };
    Object.keys(set).forEach((k) => { out[k] = m(LE.fx.apply(src, { fx: __te(set[k]) })); });
    /* hue: a coloured version keeps its channel ratios */
    const col = __split(w, hh, -6, -1, 0.25); for (let i = 0; i < col.data.length; i += 3) { col.data[i] *= 1.4; col.data[i + 2] *= 0.5; }
    const rat = (c) => { const d = c.getContext('2d').getImageData(20, 20, 60, 60).data; let R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { R += __lin(d[i]); G += __lin(d[i + 1]); B += __lin(d[i + 2]); } return [R / G, B / G]; };
    out.hue = [rat(LE.fx.apply(col, { fx: [] })), rat(LE.fx.apply(col, { fx: __te({ b2: 1, extent: 256 }) }))];
    return out;
  });
  const ev = (a, b) => Math.log2(a.mean / b.mean);
  for (const k of ['eigf', 'guided', 'quant']) {
    const dDark = ev(r[k].dark, r.base.dark), dBright = ev(r[k].bright, r.base.bright), cv = r[k].dark.cv / r.base.dark.cv;
    h.assert(Math.abs(dDark - 1) < 0.1, k + ': dark half lifted by ' + dDark.toFixed(3) + ' EV (expected 1)');
    h.assert(Math.abs(dBright) < 0.05, k + ': bright half moved by ' + dBright.toFixed(3) + ' EV');
    h.assert(cv > 0.9 && cv < 1.1, k + ': local contrast (std / mean) of the dark texture kept, ratio ' + cv.toFixed(3));
    /* whole halves, the transition at the edge included */
    h.assert(Math.abs(ev(r[k].darkAll, r.base.darkAll) - 1) < 0.15 && Math.abs(ev(r[k].brightAll, r.base.brightAll)) < 0.05, k + ': whole halves ' + ev(r[k].darkAll, r.base.darkAll).toFixed(3) + ' / ' + ev(r[k].brightAll, r.base.brightAll).toFixed(3));
  }
  /* off a RAW layer the radius is that of a 3000-pixel picture: on this 256-pixel one the mask is smoothed over a quarter of the width.
     It still follows the edge (the halves keep apart); texture that close to a strong edge is no longer smoothed out of the mask. */
  h.assert(ev(r.wide.dark, r.base.dark) > 0.75 && ev(r.wide.dark, r.base.dark) < 1.05 && Math.abs(ev(r.wide.bright, r.base.bright)) < 0.05, 'very wide mask: ' + ev(r.wide.dark, r.base.dark).toFixed(3) + ' / ' + ev(r.wide.bright, r.base.bright).toFixed(3));
  h.assert(Math.abs(ev(r.half.dark, r.base.dark) - 0.5) < 0.06, 'half a stop: ' + ev(r.half.dark, r.base.dark));
  /* without the mask the same curve acts on every pixel: the average still moves, the texture is squeezed or stretched */
  h.assert(Math.abs(ev(r.none.dark, r.base.dark) - 1) < 0.2 && Math.abs(r.none.dark.cv / r.base.dark.cv - 1) > Math.abs(r.eigf.dark.cv / r.base.dark.cv - 1), 'detail none is a plain curve: ' + JSON.stringify([r.none.dark, r.base.dark]));
  h.assert(Math.abs(r.hue[0][0] - r.hue[1][0]) < 0.04 && Math.abs(r.hue[0][1] - r.hue[1][1]) < 0.03, 'channel ratios kept: ' + JSON.stringify(r.hue));
  h.assert.noErrors(pg);
};

cases['tone equalizer: fit mask to photo answers sensible mask exposure and contrast for a dark and a bright picture'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async () => {
    const FX = LE.fx, T = FX.darkroom.toneEqualizer;
    const pic = (lo, hi) => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const x = c.getContext('2d'), id = x.createImageData(200, 100); for (let i = 0; i < 200 * 100; i++) { const v = Math.round(lo + (hi - lo) * (i % 200) / 199); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; } x.putImageData(id, 0, 0); return c; };
    const out = {};
    for (const [name, lo, hi] of [['dark', 2, 40], ['bright', 150, 255], ['flat', 128, 128]]) {
      const c = pic(lo, hi), stats = await FX.analyze(c), entry = { id: 'e1', type: 'tone-equalizer', on: true, amount: 1, blend: 'normal', p: {} };
      const a = await FX.actions.run('tone-equalizer.auto', { layer: { id: 'L', fx: [entry] }, entry, stats });
      const b = await FX.actions.run('tone-equalizer.auto', { layer: { id: 'L', fx: [entry] }, entry, stats: null, image: c });
      const p = a.ok && a.ops[0] ? a.ops[0].p : null, lum = stats.percentiles.luma;
      const map = (d) => T.pivot + (T.ev(d) + p.maskExposure - T.pivot) * p.maskContrast;
      out[name] = { ok: a.ok, op: a.ops[0], p, fromImage: b.ok && b.ops[0] ? b.ops[0].p : null, lo: p ? map(lum.p5) : null, hi: p ? map(lum.p95) : null, message: a.message };
    }
    out.nothing = await FX.actions.run('tone-equalizer.auto', { layer: { id: 'L' }, stats: null });
    /* without an entry the answer adds one; presets set the nine bands */
    out.add = await FX.actions.run('tone-equalizer.auto', { layer: { id: 'L', fx: [] }, stats: await FX.analyze(pic(2, 40)) });
    const entry = { id: 'e1', type: 'tone-equalizer', on: true, amount: 1, blend: 'normal', p: {} };
    out.presets = {};
    for (const k of ['compress', 'lift', 'recover']) out.presets[k] = await FX.actions.run('tone-equalizer.' + k, { layer: { id: 'L', fx: [entry] }, entry });
    out.valid = FX.validate({ type: 'tone-equalizer', p: Object.assign({}, out.dark.p, out.presets.compress.ops[0].p) }).warnings.length;
    return out;
  });
  for (const k of ['dark', 'bright']) {
    const o = r[k];
    h.assert(o.ok && o.op.op === 'fx.update' && o.op.id === 'e1' && Object.keys(o.p).sort().join() === 'maskContrast,maskExposure', k + ': one update of the two mask parameters');
    h.assert(Math.abs(o.lo + 7) < 0.35 && Math.abs(o.hi + 1) < 0.35, k + ': 5th and 95th percentile land at ' + o.lo.toFixed(2) + ' and ' + o.hi.toFixed(2) + ' EV of the mask');
    h.assert(o.p.maskContrast >= 0.25 && o.p.maskContrast <= 4 && Math.abs(o.p.maskExposure) <= 4, k + ': inside the ranges');
    h.assert(Math.abs(o.fromImage.maskExposure - o.p.maskExposure) < 0.3 && Math.abs(o.fromImage.maskContrast / o.p.maskContrast - 1) < 0.15, k + ': the same from the picture when statistics are missing: ' + JSON.stringify([o.p, o.fromImage]));
    h.assert(/Mask fitted/.test(o.message), k + ': says what it did');
  }
  h.assert(r.dark.p.maskExposure > 2 && r.bright.p.maskExposure < -2, 'a dark picture is raised, a bright one lowered: ' + r.dark.p.maskExposure + ', ' + r.bright.p.maskExposure);
  h.assert(r.dark.p.maskContrast < r.bright.p.maskContrast, 'the narrower range gets more contrast');
  h.assert(r.flat.ok && r.flat.p.maskContrast === 4 && Math.abs(r.flat.lo + 4) < 0.2, 'a flat picture sits on the middle band: ' + JSON.stringify(r.flat.p));
  h.assert(r.nothing.ok === false && r.nothing.ops.length === 0, 'nothing to measure: refused in words');
  h.assert(r.add.ok && r.add.ops[0].op === 'fx.add' && r.add.ops[0].entry.type === 'tone-equalizer', 'without an entry the effect is added');
  h.assert(r.presets.lift.ops[0].p.b0 > 1 && r.presets.lift.ops[0].p.b8 === 0 && r.presets.recover.ops[0].p.b8 < -1 && r.presets.recover.ops[0].p.b0 === 0 && r.presets.compress.ops[0].p.b0 > 0 && r.presets.compress.ops[0].p.b8 < 0, 'presets');
  ['compress', 'lift', 'recover'].forEach((k) => h.assert.equal(Object.keys(r.presets[k].ops[0].p).length, 9, k + ' sets nine bands'));
  h.assert.equal(r.valid, 0, 'answers are valid parameters');
  h.assert.noErrors(pg);
};

cases['tone equalizer: a smooth ramp stays monotonic under extreme opposite bands'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const T = LE.fx.darkroom.toneEqualizer, D = LE.fx.defaults('tone-equalizer'), w = 384, hh = 48, src = __ramp(w, hh, -9, 0.5), out = { runs: {} };
    const zig = { b0: 2, b1: -2, b2: 2, b3: -2, b4: 2, b5: -2, b6: 2, b7: -2, b8: 2 }, cliff = { b0: 2, b1: 2, b2: 2, b3: 2, b4: -2, b5: -2, b6: -2, b7: -2, b8: -2 };
    const sets = { eigf: Object.assign({ extent: w }, zig), guided: Object.assign({ extent: w, detail: 'guided' }, zig), none: Object.assign({ detail: 'none' }, zig), wide: Object.assign({}, zig),
      contrast: Object.assign({ extent: w, maskContrast: 3, maskExposure: 0.5 }, zig), sharp: Object.assign({ extent: w, smoothing: 0, feather: 100 }, zig), cliff: Object.assign({ extent: w }, cliff) };
    Object.keys(sets).forEach((k) => {
      const col = __cols(LE.fx.apply(src, { fx: __te(sets[k]) })); let drop = 0, rise = 0;
      for (let x = 1; x < w; x++) { drop = Math.max(drop, col[x - 1] - col[x]); rise = Math.max(rise, col[x] - col[x - 1]); }
      out.runs[k] = { drop, rise, first: col[0], last: col[w - 1] };
    });
    /* the curve itself: output EV = mask EV / contrast + gain never falls; without the safeguard it would */
    out.slopes = [1, 3, 0.25].map((c) => { const p = Object.assign({}, D, zig, { maskContrast: c }), g = T.curve(p), raw = T.curve(p, { guard: false }), hstep = 8 / 256 / c; let a = Infinity, b = Infinity; for (let i = 1; i < g.length; i++) { a = Math.min(a, hstep + g[i] - g[i - 1]); b = Math.min(b, hstep + raw[i] - raw[i - 1]); } return { c, guarded: a, raw: b }; });
    return out;
  });
  Object.keys(r.runs).forEach((k) => {
    const o = r.runs[k];
    h.assert(o.drop <= 0.5, k + ': the ramp never falls (largest drop between columns ' + o.drop.toFixed(3) + ' of 255)');
    h.assert(o.last > o.first + 40, k + ': still a ramp, ' + o.first.toFixed(1) + ' to ' + o.last.toFixed(1));
  });
  r.slopes.forEach((s) => { h.assert(s.guarded > 0, 'contrast ' + s.c + ': output EV rises with mask EV (' + s.guarded + ')'); h.assert(s.raw < 0, 'contrast ' + s.c + ': the raw curve would invert tones (' + s.raw + ')'); });
  h.assert.noErrors(pg);
};

cases['tone equalizer: tiled export equals untiled; the draft while dragging is close; the same picture twice is identical'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const P = [
    ['compress', { b0: 1, b1: 0.9, b2: 0.7, b3: 0.4, b4: 0.1, b5: -0.2, b6: -0.45, b7: -0.65, b8: -0.8, extent: 320, maskExposure: 0.5, maskContrast: 1.2 }],
    ['guided-wide', { b1: 1.2, b2: 1, b3: 0.6, b7: -0.6, b8: -1, detail: 'guided', extent: 320, radius: 5, feather: 70 }],
    ['quantized', { b2: 1, b3: 0.8, b6: -0.5, extent: 320, quantize: 1, radius: 1 }],
    ['default-extent', { b1: 1, b2: 1, b3: 0.5, b7: -0.5, b8: -0.8 }]
  ];
  const r = await pg.evaluate((P) => {
    const src = __scene(320, 208), out = { reach: {} }, FX = LE.fx;
    out.none = FX.apply(src, { fx: [] }).toDataURL('image/png');
    P.forEach(([k, p]) => {
      out[k] = FX.apply(src, { fx: __te(p) }).toDataURL('image/png');
      out[k + 'Again'] = FX.apply(src, { fx: __te(p) }).toDataURL('image/png');
      out[k + 'Tiled'] = FX.apply(src, { fx: __te(p), tile: 128 }).toDataURL('image/png');
      out.reach[k] = FX.get('tone-equalizer').radius(FX.validate({ type: 'tone-equalizer', p }).entry.p, 1, { w: 320, h: 208 });
    });
    /* draft: an 8-bit canvas, as the studio previews it */
    const c = document.createElement('canvas'); c.width = 320; c.height = 208; c.getContext('2d').drawImage(FX.apply(src, { fx: [] }), 0, 0);
    out.full = FX.apply(c, { fx: __te(P[0][1]) }).toDataURL('image/png');
    FX.interactive(true); try { out.draft = FX.apply(c, { fx: __te(P[0][1]), preview: true }).toDataURL('image/png'); } finally { FX.interactive(false); }
    return out;
  }, P);
  for (const [k] of P) {
    const d = await fx.diff(pg, png(r.none), png(r[k]));
    h.assert(d.mean > 3, k + ' changes the picture: ' + d.mean);
    await fx.same(pg, png(r[k]), png(r[k + 'Again']), k + ': deterministic', { max: 0, over: 0 });
    await fx.same(pg, png(r[k]), png(r[k + 'Tiled']), k + ': whole vs 128-pixel tiles', { max: 2, over: 0 });
    h.assert(r.reach[k] > 0 && r.reach[k] < 1200, k + ' reach ' + r.reach[k]);
  }
  const dd = await fx.diff(pg, png(r.full), png(r.draft), 8);
  h.assert(!dd.sizeMismatch && dd.mean < 4, 'draft is close to the full render: ' + JSON.stringify(dd));
  h.assert.noErrors(pg);
};

cases['tone equalizer: pass count and timings (printed with FX_TIMINGS=1)'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const FX = LE.fx, src = __scene(1024, 768), p = { b1: 1, b2: 0.9, b3: 0.6, b7: -0.5, b8: -0.8, extent: 1024 }, out = {};
    FX.apply(src, { fx: __te(p) });   /* compile */
    for (const [k, q] of [['eigf', p], ['none', Object.assign({ detail: 'none' }, p)]]) {
      FX.profile(true); const t0 = performance.now(); FX.apply(src, { fx: __te(q) }); const wall = performance.now() - t0; out[k] = { wall, passes: FX.profile(false) };
    }
    return out;
  });
  const own = (list) => (list || []).filter((q) => /tone-equalizer/.test(JSON.stringify(q)));
  if (process.env.FX_TIMINGS) console.log(JSON.stringify(Object.keys(r).map((k) => [k, Math.round(r[k].wall * 10) / 10, r[k].passes.map((q) => q.label + ' ' + q.w + 'x' + q.h + ' ' + Math.round(q.ms * 10) / 10)]), null, 1));
  h.assert(Array.isArray(r.eigf.passes) && own(r.eigf.passes).length === 4, 'four passes of its own with a mask: ' + JSON.stringify(r.eigf.passes).slice(0, 600));
  h.assert(r.none.passes.length < r.eigf.passes.length && r.none.passes.length <= 2, 'one colour pass without a mask: ' + JSON.stringify(r.none.passes).slice(0, 300));
  h.assert.noErrors(pg);
};

/* A grey positive ramp (2^-6 .. 1, left to right) photographed as a colour negative: density d = dmax + 0.6 log10(y) above an
   orange base, transmission 10^-d; the top `clear` rows are bare film base, as at the edge of a frame. */
const NEG = `
  window.__negBase = [0.7, 0.35, 0.18];
  window.__neg = function (w, h, clear) {
    var d = new Float32Array(w * h * 3), B = __negBase;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var pos = Math.pow(2, -6 + 6 * x / (w - 1)), den = y < clear ? 0 : Math.max(0, 1.6 + 0.6 * Math.log10(pos)), o = (y * w + x) * 3;
      for (var c = 0; c < 3; c++) d[o + c] = B[c] * Math.pow(10, -den);
    }
    return { data: d, width: w, height: h, channels: 3, space: 'linear' };
  };
  window.__hex = function (lin) { return '#' + lin.map(function (v) { var b = Math.round(255 * LE.fx.math.linearToSrgb(v)); return (b < 16 ? '0' : '') + b.toString(16); }).join(''); };
`;

cases['film negative: registered in Colour with its fit action; inverting a known negative gives the positive back, neutral and in order'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  await pg.evaluate(NEG);
  const r = await pg.evaluate(() => {
    const FX = LE.fx, d = FX.get('film-negative'), acts = FX.actions.list().map((a) => a.id);
    const src = __neg(256, 48, 0), out = FX.apply(src, { fx: [{ type: 'film-negative', p: { base: __hex(__negBase), dmax: 1.6, contrast: 1 } }] });
    const px = out.getContext('2d').getImageData(0, 0, out.width, out.height).data, cols = [];
    for (let x = 0; x < 256; x += 15) { const i = (24 * 256 + x) * 4; cols.push({ x, r: px[i], g: px[i + 1], b: px[i + 2], want: Math.round(255 * FX.math.linearToSrgb(Math.pow(2, -6 + 6 * x / 255))) }); }
    const bw = FX.apply(src, { fx: [{ type: 'film-negative', p: { mode: 'bw', base: '#ff0000' } }] }).getContext('2d').getImageData(100, 20, 1, 1).data;
    return { section: d.ui.section, controls: d.ui.controls, acts, cols, bw: Array.from(bw), plan: FX.negative.plan({}) };
  });
  h.assert(r.section === 'Colour' && r.acts.indexOf('film-negative.auto') >= 0 && r.controls[0].action === 'film-negative.auto', 'Colour section, Fit to photo first: ' + JSON.stringify(r.controls[0]));
  for (const c of r.cols) {
    h.assert(Math.abs(c.g - c.want) <= 3, 'x ' + c.x + ': the positive comes back (' + c.g + ' for ' + c.want + ')');
    h.assert(Math.abs(c.r - c.g) <= 3 && Math.abs(c.b - c.g) <= 3, 'x ' + c.x + ': the orange mask is gone, grey stays grey: ' + [c.r, c.g, c.b]);
  }
  for (let i = 1; i < r.cols.length; i++) h.assert(r.cols[i].g >= r.cols[i - 1].g, 'tones stay in order at x ' + r.cols[i].x);
  h.assert(r.bw[0] === r.bw[1] && r.bw[1] === r.bw[2], 'black and white mode gives grey: ' + r.bw);
  h.assert(r.plan.base.length === 3 && r.plan.k[0] === 1.6, 'the plan is exposed for tools: ' + JSON.stringify(r.plan));
  h.assert.noErrors(pg);
};

cases['film negative: fit to photo finds the film base, the density range and a neutral balance'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  await pg.evaluate(NEG);
  const r = await pg.evaluate(async () => {
    const FX = LE.fx, src = __neg(320, 96, 10), shown = FX.apply(src, { fx: [] });
    const c = document.createElement('canvas'); c.width = shown.width; c.height = shown.height; c.getContext('2d').drawImage(shown, 0, 0);
    const entry = { id: 'n1', type: 'film-negative', p: FX.defaults('film-negative') }, layer = { id: 'L', fx: [entry] };
    const res = { p: FX.negative.fit(c, 'color') }, ran = await FX.actions.run('film-negative.auto', { layer, entry, image: c });
    const flat = document.createElement('canvas'); flat.width = 64; flat.height = 64; const fc = flat.getContext('2d'); fc.fillStyle = '#808080'; fc.fillRect(0, 0, 64, 64);
    const none = await FX.actions.run('film-negative.auto', { layer, entry }), dull = await FX.actions.run('film-negative.auto', { layer, entry, image: flat });
    res.message = ran.message; res.ops = ran.ops.length;
    const fitted = FX.apply(src, { fx: [{ type: 'film-negative', p: Object.assign({}, res.p) }] }).getContext('2d').getImageData(0, 0, 320, 96).data;
    let worst = 0; for (let x = 0; x < 320; x += 8) { const i = (60 * 320 + x) * 4; worst = Math.max(worst, Math.abs(fitted[i] - fitted[i + 1]), Math.abs(fitted[i + 2] - fitted[i + 1])); }
    return { p: res.p, msg: res.message, ops: res.ops, want: __hex(__negBase), none, dull, worst };
  });
  const hx = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const got = hx(r.p.base), want = hx(r.want);
  h.assert(got.every((v, i) => Math.abs(v - want[i]) <= 4), 'film base read from the clear edge: ' + r.p.base + ' for ' + r.want);
  h.assert(Math.abs(r.p.dmax - 1.6) < 0.12, 'density range: ' + r.p.dmax);
  h.assert(Math.abs(r.p.red) <= 4 && Math.abs(r.p.blue) <= 4, 'balance stays near 0 for an evenly dense negative: ' + r.p.red + ' / ' + r.p.blue);
  h.assert(r.worst <= 6, 'the fitted print is grey: worst channel gap ' + r.worst);
  h.assert(r.ops === 1 && /Fitted/.test(r.msg), 'the action answers one update with a message: ' + r.ops + ' ' + r.msg);
  h.assert(r.none.ok === false && /not ready/.test(r.none.message), 'no picture yet: a message, not an error');
  h.assert(r.dull.ok === false && /negative/.test(r.dull.message), 'a flat grey picture is not taken for a negative: ' + JSON.stringify(r.dull));
  h.assert(!/\u2014/.test(r.msg + r.none.message + r.dull.message), 'no em dashes in messages');
  h.assert.noErrors(pg);
};

cases['hot pixels: defaults change nothing; single hot points go, a small star and the texture stay; tiles match'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const FX = LE.fx, w = 192, hh = 128, d = new Float32Array(w * hh * 3), hot = [[20, 20], [100, 64], [150, 30], [40, 100], [128, 127 - 6]];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const v = 0.05 * (1 + 0.2 * __h(x, y)) * (1 + x / w), o = (y * w + x) * 3; d[o] = v; d[o + 1] = v * 0.9; d[o + 2] = v * 1.1; }
    hot.forEach(([x, y], k) => { const o = (y * w + x) * 3; if (k % 2) d[o + 1] = 4; else { d[o] = d[o + 1] = d[o + 2] = 3; } });
    for (let y = 60; y < 65; y++) for (let x = 60; x < 65; x++) { const o = (y * w + x) * 3; d[o] = d[o + 1] = d[o + 2] = 2; }
    const src = { data: d, width: w, height: hh, channels: 3, space: 'linear' };
    const none = FX.apply(src, { fx: [] }), def = FX.apply(src, { fx: [{ type: 'hot-pixels', p: {} }] }), on = FX.apply(src, { fx: [{ type: 'hot-pixels', p: { strength: 100 } }] });
    const tiled = FX.apply(src, { fx: [{ type: 'hot-pixels', p: { strength: 100 } }], tile: 64 });
    const g = (c, x, y) => Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data).slice(0, 3);
    return {
      none: none.toDataURL('image/png'), def: def.toDataURL('image/png'), on: on.toDataURL('image/png'), tiled: tiled.toDataURL('image/png'),
      hotBefore: hot.map(([x, y]) => g(none, x, y)), hotAfter: hot.map(([x, y]) => g(on, x, y)), around: hot.map(([x, y]) => g(none, x + 3, y)),
      star: [g(none, 62, 62), g(on, 62, 62)], section: FX.get('hot-pixels').ui.section, reach: FX.get('hot-pixels').radius({ strength: 100 }, 1)
    };
  });
  await fx.same(pg, png(r.none), png(r.def), 'strength 0 changes nothing', { max: 0, over: 0 });
  r.hotAfter.forEach((c, i) => {
    h.assert(Math.max(...r.hotBefore[i]) > 200, 'hot pixel ' + i + ' is there before: ' + r.hotBefore[i]);
    h.assert(c.every((v, k) => Math.abs(v - r.around[i][k]) <= 20), 'hot pixel ' + i + ' takes its surroundings: ' + c + ' near ' + r.around[i]);
  });
  h.assert(r.star[1].every((v, k) => v === r.star[0][k]), 'a 5 x 5 star is kept: ' + r.star[0] + ' -> ' + r.star[1]);
  const d = await fx.diff(pg, png(r.none), png(r.on));
  h.assert(d.over < 0.002, 'only the hot points change, not the texture: ' + JSON.stringify(d));
  await fx.same(pg, png(r.on), png(r.tiled), 'whole vs 64-pixel tiles', { max: 0, over: 0 });
  h.assert(r.section === 'Detail' && r.reach >= 2 && r.reach <= 4, 'Detail section, a reach of a few pixels: ' + r.reach);
  h.assert.noErrors(pg);
};

module.exports = cases;
