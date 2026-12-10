'use strict';
/* Noise reduction of RAW layers: the noise estimate of the working copy (assets/js/raw/raw-work-worker.js, stats.noise) and the two
   luminance denoisers of develop.detail (assets/js/fx/le-fx-develop.js): 'guided' (unchanged) and 'nlmeans'. Every RAW is a
   synthetic DNG with known sensor noise (tools/dng-synth), so the noise-free picture is known. */
const fx = require('./lib/fx');

const cases = {};

/* develop.detail as it was before 'method' and 'auto' existed, registered under another id: the reference for "nothing changed". */
const OLD = `
  (function () {
    var FX = LE.fx, M = FX.math;
    var NR_PASS1 = 'vec4 fx(){ vec4 s = texture(u_src, v_uv); float Y = max(dot(s.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0); float A = sqrt(Y + 1e-4); return vec4(A, A * A, 0.0, 1.0); }';
    var NR_PASS2 = 'uniform float u_eps; vec4 fx(){ vec4 m = texture(u_src, v_uv); float v = max(m.y - m.x * m.x, 0.0); float a = v / (v + u_eps); return vec4(a, m.x - a * m.x, 0.0, 1.0); }';
    var DETAIL_FINAL = [
      'uniform sampler2D u_a, u_ab, u_c, u_s, u_m; uniform vec4 u_k; uniform vec4 u_q;',
      'vec4 fx(){ vec4 s = texture(u_src, v_uv); vec3 c = s.rgb; float Y = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0);',
      '  float A = texture(u_a, v_uv).x; float An = A;',
      '  if (u_q.z > 0.5) { vec4 ab = texture(u_ab, v_uv); float nr = ab.x * A + ab.y; An = mix(A, nr, u_k.x); An = mix(An, A, u_k.y); }',
      '  if (u_q.w > 0.5) { float D = A - texture(u_s, v_uv).x; float ad = abs(D); float g = ad < u_q.x ? (ad / max(u_q.x, 1e-6)) * (ad / max(u_q.x, 1e-6)) : 1.0;',
      '    float E = abs(A - texture(u_m, v_uv).x); g *= u_q.y > 0.0 ? smoothstep(u_q.y * 0.5, u_q.y, E) : 1.0; An += u_k.w * g * D; }',
      '  float Yn = max(An * An - 1e-4, 0.0);',
      '  vec3 chroma = Y > 1e-6 ? c / Y : vec3(1.0);',
      '  if (u_k.z > 0.0) { vec3 bc = texture(u_c, v_uv).rgb; float bY = dot(bc, vec3(0.2126, 0.7152, 0.0722)); if (bY > 1e-6) chroma = mix(chroma, bc / bY, u_k.z); }',
      '  vec3 o = Y > 1e-6 ? chroma * Yn : c + (Yn - Y);',
      '  return vec4(o * s.a, s.a); }'
    ].join('\\n');
    function detailPlan(p) {
      var lum = p.luminance / 100, col = p.color / 100, sh = p.sharpen / 100;
      if (!lum && !col && !sh) return null;
      return {
        lum: lum, col: col, sh: sh,
        sNR: 1.2 + 2.0 * lum, eps: Math.pow(0.0009 + 0.012 * lum, 2), keep: (p.lumDetail / 100) * 0.35,
        sC: (1.5 + 7.5 * col) * (1 - 0.6 * p.colorDetail / 100), sS: p.radius, sM: p.radius * 3,
        thr: 0.0035 * (1 - p.detail / 100) + 0.0002, mask: p.masking / 100 * 0.02, amt: sh * 1.6
      };
    }
    FX.register({
      id: 'old.detail', name: 'Detail (before)', group: 'detail', version: 1, space: 'linear',
      source: { order: 20 },
      params: {
        sharpen: { type: 'number', min: 0, max: 150, default: 0, step: 1, label: 'Sharpening amount' },
        radius: { type: 'number', min: 0.5, max: 3, default: 1, step: 0.1, unit: 'px', label: 'Radius' },
        detail: { type: 'number', min: 0, max: 100, default: 25, step: 1, label: 'Detail' },
        masking: { type: 'number', min: 0, max: 100, default: 0, step: 1, label: 'Masking' },
        luminance: { type: 'number', min: 0, max: 100, default: 0, step: 1, label: 'Luminance noise' },
        lumDetail: { type: 'number', min: 0, max: 100, default: 50, step: 1, label: 'Luminance detail' },
        color: { type: 'number', min: 0, max: 100, default: 0, step: 1, label: 'Colour noise' },
        colorDetail: { type: 'number', min: 0, max: 100, default: 50, step: 1, label: 'Colour detail' }
      },
      radius: function (p, sc) {
        var q = detailPlan(p); if (!q) return 0;
        var r = 0, R2 = M.blurReach;
        if (q.lum) r = 2 * R2(q.sNR * sc);
        return Math.ceil(r + Math.max(q.col ? R2(q.sC * sc) : 0, q.sh ? R2(q.sM * sc) : 0)) + 2;
      },
      draft: function (p) { var o = {}; Object.keys(p).forEach(function (k) { o[k] = p[k]; }); o.masking = 0; return o; },
      passes: function (g, p) {
        var q = detailPlan(p);
        if (!q || !g.float) return;
        var src = g.source, a = g.pass(NR_PASS1, { u_src: src }), ab = null, c = null, s = null, mk = null;
        if (q.lum) { var m1 = g.blur(q.sNR, { source: a }), ab0 = g.pass(NR_PASS2, { u_src: m1, u_eps: q.eps }); g.release(m1); ab = g.blur(q.sNR, { source: ab0 }); g.release(ab0); }
        if (q.col) c = g.blur(q.sC, { source: src });
        if (q.sh) { s = g.blur(q.sS, { source: a }); mk = q.mask > 0 ? g.blur(q.sM, { source: a }) : s; }
        var out = g.pass(DETAIL_FINAL, { u_src: src, u_a: a, u_ab: ab || a, u_c: c || src, u_s: s || a, u_m: mk || a, u_k: [q.lum ? 1 : 0, q.keep, q.col, q.amt], u_q: [q.thr, q.mask, q.lum ? 1 : 0, q.sh ? 1 : 0] });
        [a, ab, c, s].forEach(function (h) { if (h) g.release(h); }); if (mk && mk !== s) g.release(mk);
        return out;
      },
      support: { needs: ['webgl2', 'webgl-float'], wants: [], memoryMB: 160 }
    });
  })();
`;

const PREP = `
  window.__dng = function (o) {
    o = o || {}; var S = LEDngSynth, W = o.W || 384, H = o.H || 256, sc = S.scene(W, H, o.kind || 'natural', { sigma: o.sigma == null ? 0.8 : o.sigma }), cam = S.cameraFor();
    var mos = S.mosaic(sc, Object.assign({ bits: 14, black: 256, white: 16383, cam: cam, headroom: o.headroom || 0.9, exposure: o.exposure || 1, noise: o.noise || null, seed: o.seed || 1 }));
    var bytes = S.writeDNG({ width: W, height: H, mosaic: mos, bits: 14, black: 256, white: 16383, cam: cam, compression: 'lj92', tile: [128, 128], shutter: o.shutter, iso: o.iso });
    return { file: new File([bytes], o.name || 'synthetic.dng', { type: '' }), sc: sc, bytes: bytes };
  };
  window.__raw = function () {
    if (window.LE.rawLayer) return LE.rawLayer.ready();
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = '/assets/js/raw/le-raw-layer.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }).then(function () { return LE.rawLayer.ready(); });
  };
  /* the working copy of a RAW layer as the renderer gets it (scene-linear float RGB) */
  window.__work = function (layer) { var st = LE.fx.develop.split(layer.fx); return LE.rawLayer.provide(layer, { preview: false, targetMax: 4000, entries: st.dev }); };
  /* the develop stage with a given stack; o.noise is what the RAW layer would inject (ctx.noise), o.tile cuts the render into tiles,
     o.draft renders as while a control is dragged */
  window.__dev = function (layer, fxList, o) {
    o = o || {}; var D = LE.fx.develop, l = JSON.parse(JSON.stringify(layer)); l.fx = fxList; var st = D.split(l.fx);
    return LE.rawLayer.provide(l, { preview: false, targetMax: 4000, entries: st.dev }).then(function (src) {
      var ctx = Object.assign({}, src.ctx); if (o.noise) ctx.noise = o.noise; if (o.noNoise) delete ctx.noise;
      if (o.draft) LE.fx.interactive(true);
      try { return LE.fx.apply(src.source, { fx: D.inject(st.dev, ctx), box: src.box, tile: o.tile || 0, preview: !!o.draft }); } finally { if (o.draft) LE.fx.interactive(false); }
    });
  };
  window.__px = function (c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; };
  window.__lum = function (d, i) { return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; };
  /* PSNR of 8-bit pictures: all channels, and luminance alone */
  window.__psnr = function (a, b) { var A = __px(a), B = __px(b), s = 0, sl = 0, n = A.length / 4; for (var i = 0; i < A.length; i += 4) { for (var j = 0; j < 3; j++) { var e = A[i + j] - B[i + j]; s += e * e; } var el = __lum(A, i) - __lum(B, i); sl += el * el; } return { rgb: 10 * Math.log10(65025 / (s / (3 * n))), y: 10 * Math.log10(65025 / (sl / n)) }; };
  window.__maxDiff = function (a, b) { var A = __px(a), B = __px(b), m = 0, n = 0; for (var i = 0; i < A.length; i++) { var e = Math.abs(A[i] - B[i]); if (e > m) m = e; if (e) n++; } return { max: m, differing: n }; };
  /* gradient energy of a vertical step edge: the rectangle's rows are averaged into one profile across the edge (noise along the edge
     averages out, blur across it does not), then its squared steps are summed. A blurred edge has less. */
  window.__edge = function (c, r) { var d = __px(c), w = c.width, prof = [], s = 0, x, y; for (x = r[0]; x <= r[2]; x++) { var m = 0; for (y = r[1]; y < r[3]; y++) m += __lum(d, (y * w + x) * 4); prof.push(m / (r[3] - r[1])); } for (x = 1; x < prof.length; x++) s += (prof[x] - prof[x - 1]) * (prof[x] - prof[x - 1]); return s; };
  /* the noise a working copy really has: variance of (noisy - clean) luminance against clean luminance, a line through the bins */
  window.__trueNoise = function (noisy, clean) {
    var n = clean.width * clean.height, A = noisy.data, B = clean.data, NB = 24, bins = [], i, k;
    for (k = 0; k < NB; k++) bins.push([0, 0, 0, 0]);
    for (i = 0; i < n; i++) { var y = __lum(B, i * 3), e = __lum(A, i * 3) - y; if (!(y > 0.004) || y > 0.7) continue; k = Math.min(NB - 1, Math.floor(Math.sqrt(y / 0.7) * NB)); var b = bins[k]; b[0]++; b[1] += y; b[2] += e; b[3] += e * e; }
    var Sw = 0, Sm = 0, Sv = 0, Smm = 0, Smv = 0;
    bins.forEach(function (b) { if (b[0] < 300) return; var m = b[1] / b[0], v = b[3] / b[0] - Math.pow(b[2] / b[0], 2), w = b[0] / (v * v); Sw += w; Sm += w * m; Sv += w * v; Smm += w * m * m; Smv += w * m * v; });
    var a = (Sw * Smv - Sm * Sv) / (Sw * Smm - Sm * Sm);
    return { a: a, b: (Sv - a * Sm) / Sw };
  };
  window.__worker = null;
  window.__stats = function (src, extra) {
    var w = window.__worker || (window.__worker = new Worker('/assets/js/raw/raw-work-worker.js')), copy = new Float32Array(src.data), id = Math.random().toString(36).slice(2);
    return new Promise(function (res, rej) {
      function on(ev) { if (ev.data.id !== id || ev.data.progress != null) return; w.removeEventListener('message', on); ev.data.ok ? res(ev.data.result) : rej(new Error(ev.data.error)); }
      w.addEventListener('message', on);
      w.postMessage(Object.assign({ id: id, cmd: 'stats', data: copy.buffer, width: src.width, height: src.height }, extra || {}), [copy.buffer]);
    });
  };
` + OLD;

async function page(browser, base, opts) {
  const pg = await fx.page(browser, base, opts);
  await pg.addScriptTag({ url: base + '/tools/dng-synth/dng-synth.js' });
  await pg.evaluate(PREP);
  return pg;
}
const BASIC = { type: 'develop.basic', p: { profile: 'standard' } };

const DETAIL = (p) => ({ type: 'develop.detail', p });
const png = (url) => Buffer.from(url.split(',')[1], 'base64');

cases['unchanged: defaults and method "guided" draw exactly what develop.detail drew before, whole and tiled, with or without a noise estimate'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async (B) => {
    await __raw();
    const noisy = await LE.raw.open(__dng({ noise: { gain: 8, read: 12 }, iso: 3200 }).file), out = [], noise = { a: 5e-4, b: 4e-6, chroma: 0.015, scale: 1 };
    const sets = [{}, { luminance: 30, color: 40, sharpen: 60, masking: 20 }, { luminance: 60 }, { luminance: 45, lumDetail: 20, color: 25 }, { sharpen: 40, radius: 1.4, detail: 60 }, { luminance: 100, lumDetail: 0, colorDetail: 100, color: 100 }];
    for (const p of sets) {
      const before = await __dev(noisy.layer, [B.basic, { type: 'old.detail', p }]), beforeTiled = await __dev(noisy.layer, [B.basic, { type: 'old.detail', p }], { tile: 128 });
      const variants = { defaults: [p, {}], guided: [Object.assign({ method: 'guided' }, p), {}], 'guided with an estimate injected': [Object.assign({ method: 'guided', auto: false }, p), { noise }], 'auto without an estimate': [Object.assign({ auto: true }, p), { noNoise: true }] };
      for (const k of Object.keys(variants)) {
        const now = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p: variants[k][0] }], variants[k][1]);
        out.push({ p, k, d: __maxDiff(now, before) });
      }
      out.push({ p, k: 'tiled', d: __maxDiff(await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p }], { tile: 128 }), beforeTiled) });
    }
    /* a float picture straight into the renderer, and the reach asked of the tiler */
    const w = 96, hh = 64, d = new Float32Array(w * hh * 3); for (let i = 0; i < d.length; i++) d[i] = Math.pow(2, -8 + 9 * ((i / 3 | 0) % w) / w) * [1, 0.8, 0.6][i % 3] * (1 + 0.2 * Math.sin(i * 12.9898));
    const src = { data: d, width: w, height: hh, channels: 3, space: 'linear' }, p2 = { luminance: 50, color: 30, sharpen: 50 };
    out.push({ p: p2, k: 'float source', d: __maxDiff(LE.fx.apply(src, { fx: [{ type: 'develop.detail', p: p2 }] }), LE.fx.apply(src, { fx: [{ type: 'old.detail', p: p2 }] })) });
    const full = (id, p) => Object.assign(LE.fx.defaults(id), p), radius = [0.5, 1, 2].map((sc) => [LE.fx.get('develop.detail').radius(full('develop.detail', p2), sc, { w: 100, h: 100 }), LE.fx.get('old.detail').radius(full('old.detail', p2), sc, { w: 100, h: 100 })]);
    /* the RAW layer keeps the noise measured at open, and a clearly noisy file opens matched to it */
    const kept = noisy.layer.raw.noise || null, opened = (noisy.layer.fx.filter((e) => e.type === 'develop.detail')[0] || {}).p || {};
    return { out, radius, kept, opened, version: LE.fx.get('develop.detail').version, def: LE.fx.defaults('develop.detail') };
  }, { basic: BASIC });
  r.out.forEach((x) => h.assert(x.d.differing === 0, x.k + ' differs from the earlier develop.detail for ' + JSON.stringify(x.p) + ': ' + JSON.stringify(x.d)));
  r.radius.forEach((x) => h.assert(x[0] === x[1], 'guided reach unchanged: ' + x));
  h.assert(r.kept && r.kept.a > 1e-4 && r.kept.a < 2e-3 && r.kept.scale > 0, 'the layer stores the noise measured at open: ' + JSON.stringify(r.kept));
  h.assert(r.opened.auto === true && r.opened.luminance >= 50 && (r.opened.method || 'guided') === 'guided', 'a noisy file opens with noise reduction matched to it: ' + JSON.stringify(r.opened));
  h.assert(r.version === 1 && r.def.method === 'guided' && r.def.auto === false && r.def.nS === 0, 'version 1, defaults guided and not auto: ' + JSON.stringify(r.def));
  h.assert.noErrors(pg);
};

cases['noise estimate: a and b follow the sensor noise of synthetic RAWs, near zero on clean ones, fast on a 4096-pixel working copy'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async () => {
    await __raw();
    const out = [], clean = {};
    for (const kind of ['chart', 'ramp', 'natural']) {
      const c = await LE.raw.open(__dng({ kind }).file), wc = (await __work(c.layer)).source, st0 = await __stats(wc, { noise: true, white: 1 });
      clean[kind] = st0.noise;
      for (const lv of [{ gain: 2, read: 4 }, { gain: 8, read: 12 }, { gain: 24, read: 25 }]) {
        const n = await LE.raw.open(__dng({ kind, noise: lv, iso: 3200 }).file), wn = (await __work(n.layer)).source;
        const t = __trueNoise(wn, wc), st = await __stats(wn, { noise: true, white: 1 }), e = st.noise;
        out.push({ kind, gain: lv.gain, ta: t.a, tb: t.b, ea: e.a, eb: e.b, ra: e.a / t.a, rb: e.b / t.b, r18: (e.a * 0.18 + e.b) / (t.a * 0.18 + t.b), chroma: e.chroma, blocks: e.blocks, p50: st.p50 });
      }
    }
    const plain = await __stats((await __work((await LE.raw.open(__dng({ kind: 'chart' }).file)).layer)).source);
    /* speed: a 4096 x 2731 picture with shading, texture and noise; the same message with and without the estimate */
    const W = 4096, H = 2731, big = new Float32Array(W * H * 3), rnd = LEDngSynth.mulberry32(3);
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 3) { const v = 0.02 + 0.6 * x / W * (0.5 + 0.5 * y / H) + ((x >> 5) + (y >> 5) & 1 ? 0.05 : 0), nz = (rnd() - 0.5) * 0.08 * Math.sqrt(v); big[o] = v + nz; big[o + 1] = v * 0.9 + nz; big[o + 2] = v * 0.7 + nz; }
    const src = { data: big, width: W, height: H };
    await __stats(src); const t0 = performance.now(); await __stats(src); const t1 = performance.now(); const bigSt = await __stats(src, { noise: true, white: 1 }); const t2 = performance.now();
    return { out, clean, plain: Object.keys(plain), ms: { without: t1 - t0, withNoise: t2 - t1 }, big: bigSt.noise };
  });
  const fmt = (x) => x.kind + ' gain ' + x.gain + ': a ' + x.ea.toExponential(2) + ' (true ' + x.ta.toExponential(2) + '), b ' + x.eb.toExponential(2) + ' (true ' + x.tb.toExponential(2) + '), variance at 0.18 x' + x.r18.toFixed(2);
  r.out.forEach((x) => console.log('    ' + fmt(x) + ', chroma ' + x.chroma + ', blocks ' + x.blocks));
  console.log('    clean: ' + JSON.stringify(r.clean) + '; 4096 x 2731: ' + r.ms.withNoise.toFixed(0) + ' ms with the estimate, ' + r.ms.without.toFixed(0) + ' ms without, ' + JSON.stringify(r.big));
  const by = (kind, gain) => r.out.filter((x) => x.kind === kind && x.gain === gain)[0];
  /* smooth scenes: a within 30 % at three noise levels; b where the scene has enough dark, flat area to show it and the noise is not tiny */
  ['chart', 'ramp'].forEach((kind) => [2, 8, 24].forEach((g) => { const x = by(kind, g); h.assert(Math.abs(x.ra - 1) <= 0.3 && Math.abs(x.r18 - 1) <= 0.3, 'a within 30 %: ' + fmt(x)); }));
  [8, 24].forEach((g) => { const x = by('chart', g); h.assert(Math.abs(x.rb - 1) <= 0.3, 'b within 30 %: ' + fmt(x)); });
  /* a textured scene (its truth is not one line: the sky is blue and the grass is not): the level stays within a factor of two */
  [2, 8, 24].forEach((g) => { const x = by('natural', g); h.assert(x.r18 > 0.5 && x.r18 < 2, 'textured scene within a factor of two: ' + fmt(x)); });
  /* the estimate rises with the noise, and a clean file reads as (almost) nothing: under a fiftieth of the variance of the mid level */
  ['chart', 'ramp', 'natural'].forEach((kind) => {
    h.assert(by(kind, 2).ea < by(kind, 8).ea && by(kind, 8).ea < by(kind, 24).ea, kind + ': a rises with the noise');
    const c = r.clean[kind], v = c.a * 0.18 + c.b, mid = by(kind, 8); h.assert(v < (mid.ta * 0.18 + mid.tb) / 40 && Math.sqrt(v) < 0.0015, kind + ' clean: sigma at 0.18 is ' + Math.sqrt(v).toExponential(2));
    h.assert(by(kind, 8).chroma > by(kind, 2).chroma && c.chroma < by(kind, 2).chroma / 10, kind + ': chroma noise follows too');
  });
  h.assert(r.out.every((x) => typeof x.p50 === 'number') && r.plain.indexOf('noise') < 0 && r.plain.indexOf('p50') >= 0, 'the luminance statistics are still there, and the stats command adds noise only when asked');
  h.assert(r.ms.withNoise - r.ms.without < 300, 'the estimate adds ' + (r.ms.withNoise - r.ms.without).toFixed(0) + ' ms on a 4096-pixel working copy');
  h.assert(r.big.a > 0 && r.big.blocks > 1000, 'estimate of the large picture: ' + JSON.stringify(r.big));
  h.assert.noErrors(pg);
};

cases['nlmeans: higher PSNR than guided against the noise-free truth at the same strength, and the edges stay'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async (B) => {
    await __raw();
    const out = [];
    for (const kind of ['chart', 'natural']) for (const lv of [{ gain: 8, read: 12 }, { gain: 24, read: 25 }]) {
      const tc = __dng({ kind }), clean = await LE.raw.open(tc.file), noisy = await LE.raw.open(__dng({ kind, noise: lv, iso: 6400 }).file);
      const est = (await __stats((await __work(noisy.layer)).source, { noise: true, white: 1 })).noise, noise = { a: est.a, b: est.b, chroma: est.chroma, scale: 1 };
      const dev = (p, o) => __dev(noisy.layer, [B.basic, { type: 'develop.detail', p }], o);
      const truth = await __dev(clean.layer, [B.basic, { type: 'develop.detail', p: {} }]), row = { kind, gain: lv.gain, est };
      const ps = async (p, o) => { const c = await dev(p, o); return { psnr: __psnr(c, truth).y, c }; };
      row.none = (await ps({ color: 40 })).psnr;
      const g50 = await ps({ color: 40, luminance: 50 }), n50 = await ps({ color: 40, luminance: 50, method: 'nlmeans' });
      const ga = await ps({ color: 40, luminance: 50, auto: true }, { noise }), na = await ps({ color: 40, luminance: 50, auto: true, method: 'nlmeans' }, { noise });
      row.guided = g50.psnr; row.nl = n50.psnr; row.guidedAuto = ga.psnr; row.nlAuto = na.psnr; row.guidedBest = 0;
      for (const L of [20, 35, 65, 80, 100]) row.guidedBest = Math.max(row.guidedBest, (await ps({ color: 40, luminance: L })).psnr);
      row.guidedBest = Math.max(row.guidedBest, g50.psnr);
      if (kind === 'chart') { /* step edges: grey ground to the white patch (strong) and to the mid-grey patch (weak), a band 8 pixels wide across each */
        const P = tc.sc.patches, band = (q) => [q.x0 - 4, q.y0 + 6, q.x0 + 4, q.y1 - 6];
        row.edge = { strong: { truth: __edge(truth, band(P[18])), noisy: __edge((await ps({ color: 40 })).c, band(P[18])), guided: __edge(g50.c, band(P[18])), nl: __edge(n50.c, band(P[18])), nlAuto: __edge(na.c, band(P[18])) }, weak: { truth: __edge(truth, band(P[21])), nl: __edge(n50.c, band(P[21])), nlAuto: __edge(na.c, band(P[21])) } };
      }
      out.push(row);
    }
    return out;
  }, { basic: BASIC });
  r.forEach((x) => {
    console.log('    ' + x.kind + ' gain ' + x.gain + ' PSNR (luminance, dB): noisy ' + x.none.toFixed(2) + ', guided 50 ' + x.guided.toFixed(2) + ', guided best ' + x.guidedBest.toFixed(2) + ', guided auto ' + x.guidedAuto.toFixed(2) + ', nlmeans 50 ' + x.nl.toFixed(2) + ', nlmeans auto ' + x.nlAuto.toFixed(2) + (x.edge ? '; edge energy / truth: strong nl ' + (x.edge.strong.nl / x.edge.strong.truth).toFixed(3) + ', nl auto ' + (x.edge.strong.nlAuto / x.edge.strong.truth).toFixed(3) + ', guided ' + (x.edge.strong.guided / x.edge.strong.truth).toFixed(3) + ', weak nl ' + (x.edge.weak.nl / x.edge.weak.truth).toFixed(3) + ', nl auto ' + (x.edge.weak.nlAuto / x.edge.weak.truth).toFixed(3) : ''));
    const what = x.kind + ' gain ' + x.gain;
    h.assert(x.nl > x.guided + 0.5 && x.nl > x.none + 1, what + ': nlmeans at luminance 50 (' + x.nl.toFixed(2) + ' dB) beats guided at 50 (' + x.guided.toFixed(2) + ') and the noisy picture (' + x.none.toFixed(2) + ')');
    h.assert(x.nlAuto > x.guidedAuto + 0.5 && x.nlAuto > x.guidedBest + 0.5, what + ': nlmeans matched to the measured noise (' + x.nlAuto.toFixed(2) + ' dB) beats guided matched (' + x.guidedAuto.toFixed(2) + ') and guided at its best slider value (' + x.guidedBest.toFixed(2) + ')');
    /* the weak edge (a tenth of the range) is judged at the ISO 6400 level; at gain 24 the noise is a third of its step and non-local means draws it crisper than the truth */
    if (x.edge) ['nl', 'nlAuto'].forEach((k) => { (x.gain === 8 ? ['strong', 'weak'] : ['strong']).forEach((e) => { const q = x.edge[e][k] / x.edge[e].truth; h.assert(Math.abs(q - 1) <= 0.15, what + ': ' + e + ' step edge keeps its gradient energy with ' + k + ' (x' + q.toFixed(3) + ')'); }); });
  });
  h.assert.noErrors(pg);
};

cases['nlmeans: tiles match the whole picture, renders repeat exactly, a drag uses fewer taps, the measurement scales with the render size'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async (B) => {
    await __raw();
    const clean = await LE.raw.open(__dng({}).file), noisy = await LE.raw.open(__dng({ noise: { gain: 8, read: 12 }, iso: 6400 }).file), noise = { a: 5e-4, b: 4e-6, chroma: 0.015, scale: 1 };
    const truth = await __dev(clean.layer, [B.basic, { type: 'develop.detail', p: {} }]);
    const stacks = { slider: [{ luminance: 50, method: 'nlmeans' }, {}], 'auto with colour and sharpening': [{ luminance: 50, method: 'nlmeans', auto: true, color: 40, sharpen: 50, masking: 30 }, { noise }], 'guided auto': [{ luminance: 30, auto: true, color: 30 }, { noise }] }, out = { tiles: [] };
    for (const k of Object.keys(stacks)) {
      const fxl = [B.basic, { type: 'develop.detail', p: stacks[k][0] }], whole = await __dev(noisy.layer, fxl, stacks[k][1]), again = await __dev(noisy.layer, fxl, stacks[k][1]);
      for (const tile of (k === 'guided auto' ? [128] : [128, 192])) out.tiles.push(   /* the guided filter's wide blurs are already 4/255 off at 192-pixel tiles at full strength, before this change */
        { k, tile, d: __maxDiff(whole, await __dev(noisy.layer, fxl, Object.assign({ tile }, stacks[k][1]))), repeat: __maxDiff(whole, again).differing });
    }
    /* pass counts and the draft */
    const S = () => LE.fx.status().stats.passes, count = async (p, o) => { const a = S(); const c = await __dev(noisy.layer, [{ type: 'develop.detail', p }], o); return { passes: S() - a, c }; };
    const none = await count({ color: 0, luminance: 0, sharpen: 0 }), g = await count({ luminance: 50 }), n = await count({ luminance: 50, method: 'nlmeans' }), nd = await count({ luminance: 50, method: 'nlmeans' }, { draft: true }), gd = await count({ luminance: 50 }, { draft: true });
    out.passes = { none: none.passes, guided: g.passes, nlmeans: n.passes, nlmeansDraft: nd.passes, guidedDraft: gd.passes };
    const fullP = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p: { luminance: 50, method: 'nlmeans' } }]), draftP = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p: { luminance: 50, method: 'nlmeans' } }], { draft: true }), noisyP = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p: {} }]);
    out.psnr = { noisy: __psnr(noisyP, truth).y, draft: __psnr(draftP, truth).y, full: __psnr(fullP, truth).y, draftVsFull: __maxDiff(draftP, fullP).differing };
    /* a measurement made at twice the render's pixel density is a quarter of the variance here */
    const p = { luminance: 50, method: 'nlmeans', auto: true }, a1 = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p }], { noise: { a: 2e-3, b: 1.6e-5, scale: 2 } }), a2 = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p }], { noise: { a: 5e-4, b: 4e-6, scale: 1 } }), a3 = await __dev(noisy.layer, [B.basic, { type: 'develop.detail', p }], { noise: { a: 2e-3, b: 1.6e-5, scale: 1 } });
    out.scale = { same: __maxDiff(a1, a2).differing, other: __maxDiff(a1, a3).differing };
    const D = LE.fx.get('develop.detail'), full = (q) => Object.assign(LE.fx.defaults('develop.detail'), q);
    out.radius = { nl: [0.25, 1, 2].map((sc) => D.radius(full({ luminance: 50, method: 'nlmeans' }), sc, { w: 100, h: 100 })), off: D.radius(full({ method: 'nlmeans' }), 1, { w: 100, h: 100 }), autoClean: D.radius(full({ luminance: 50, auto: true, method: 'nlmeans', nS: 1 }), 1, { w: 100, h: 100 }) };
    /* speed, 1024 x 683 */
    const W = 1024, H = 683, d = new Float32Array(W * H * 3), rnd = LEDngSynth.mulberry32(9); for (let i = 0; i < d.length; i += 3) { const x = (i / 3) % W, v = 0.03 + 0.5 * x / W + (rnd() - 0.5) * 0.03; d[i] = v; d[i + 1] = v * 0.9; d[i + 2] = v * 0.8; }
    const src = { data: d, width: W, height: H, channels: 3, space: 'linear' }, time = (p, draft) => { let best = 1e9; if (draft) LE.fx.interactive(true); try { for (let i = 0; i < 4; i++) { const t0 = performance.now(), c = LE.fx.apply(src, { fx: [{ type: 'develop.detail', p }], preview: !!draft }); c.getContext('2d').getImageData(0, 0, 1, 1); best = Math.min(best, performance.now() - t0); } } finally { if (draft) LE.fx.interactive(false); } return best; };
    out.ms = { none: time({}), guided: time({ luminance: 50 }), nlmeans: time({ luminance: 50, method: 'nlmeans' }), nlmeansDraft: time({ luminance: 50, method: 'nlmeans' }, true), renderer: LE.fx.status().renderer };
    return out;
  }, { basic: BASIC });
  console.log('    passes: ' + JSON.stringify(r.passes) + '; PSNR ' + JSON.stringify(r.psnr) + '; ms at 1024 x 683 ' + JSON.stringify(r.ms) + '; tiles ' + JSON.stringify(r.tiles.map((t) => t.d.max)));
  r.tiles.forEach((t) => { h.assert(t.d.max <= 2, t.k + ': whole against ' + t.tile + '-pixel tiles differs by ' + t.d.max + '/255 (' + t.d.differing + ' values)'); h.assert(t.repeat === 0, t.k + ': a second render differs'); });
  h.assert(r.passes.nlmeans > r.passes.none && r.passes.nlmeansDraft < r.passes.nlmeans && r.passes.nlmeans <= r.passes.guided, 'pass budget: ' + JSON.stringify(r.passes));
  h.assert(r.psnr.draftVsFull > 0 && r.psnr.draft > r.psnr.noisy + 0.5 && r.psnr.full >= r.psnr.draft, 'the draft is a cheaper denoise, not none: ' + JSON.stringify(r.psnr));
  h.assert(r.scale.same === 0 && r.scale.other > 0, 'noise scales with the square of render pixels per measured pixel: ' + JSON.stringify(r.scale));
  h.assert(r.radius.nl.every((v) => v === 8) && r.radius.off === 0 && r.radius.autoClean === 0, 'reach: 6 render pixels at any scale (+2), none when off or when nothing was measured: ' + JSON.stringify(r.radius));
  h.assert.noErrors(pg);
};

cases['auto: a clean file is left almost untouched, and the controls read plainly'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async (B) => {
    await __raw();
    const out = { rows: [] };
    for (const kind of ['chart', 'natural']) {
      const clean = await LE.raw.open(__dng({ kind }).file), est = (await __stats((await __work(clean.layer)).source, { noise: true, white: 1 })).noise, noise = { a: est.a, b: est.b, chroma: est.chroma, scale: 1 };
      const off = await __dev(clean.layer, [B.basic, { type: 'develop.detail', p: {} }]);
      const diff = (c) => { const A = __px(c), O = __px(off); let s = 0, m = 0; for (let i = 0; i < A.length; i++) { const e = Math.abs(A[i] - O[i]); s += e; if (e > m) m = e; } return { mean: s / (A.length * 0.75), max: m }; };
      for (const method of ['guided', 'nlmeans']) out.rows.push({ kind, method, est, auto: diff(await __dev(clean.layer, [B.basic, { type: 'develop.detail', p: { luminance: 50, auto: true, method } }], { noise })), slider: diff(await __dev(clean.layer, [B.basic, { type: 'develop.detail', p: { luminance: 50, method } }], { noise })) });
    }
    const d = LE.fx.describe('develop.detail'), inj = LE.fx.develop.inject([{ type: 'develop.detail', p: { luminance: 10 } }], { noise: { a: 3e-4, b: 2e-6, chroma: 0.01, scale: 0.68 } })[0].p, none = LE.fx.develop.inject([{ type: 'develop.detail', p: {} }], {})[0].p, bad = LE.fx.develop.inject([{ type: 'develop.detail', p: {} }], { noise: { a: NaN, b: -1 } })[0].p;
    out.ui = { controls: d.ui.controls, method: d.params.method, auto: d.params.auto, hidden: ['nA', 'nB', 'nS'].map((k) => !!(d.params[k].ui && d.params[k].ui.hidden)), text: JSON.stringify([d.params, d.ui, d.agent]), inj: [inj.nA, inj.nB, inj.nS], none: [none.nA, none.nB, none.nS], bad: [bad.nA, bad.nB, bad.nS], valid: LE.fx.validate({ type: 'develop.detail', p: { method: 'nlmeans', auto: true, nA: 3e-4, nB: 2e-6, nS: 0.68 } }) };
    return out;
  }, { basic: BASIC });
  r.rows.forEach((x) => {
    console.log('    clean ' + x.kind + ', ' + x.method + ': auto changes mean ' + x.auto.mean.toFixed(3) + ' max ' + x.auto.max + ' of 255; the slider at 50 changes mean ' + x.slider.mean.toFixed(3) + ' max ' + x.slider.max + '; estimate ' + JSON.stringify(x.est));
    h.assert(x.auto.mean < 0.2 && x.auto.max <= 8, 'auto on a clean ' + x.kind + ' (' + x.method + ') changes mean ' + x.auto.mean.toFixed(3) + ', max ' + x.auto.max + ' of 255');
    h.assert(x.auto.mean < x.slider.mean * 0.6, 'auto on a clean ' + x.kind + ' (' + x.method + ') does less than the slider alone: ' + x.auto.mean.toFixed(3) + ' against ' + x.slider.mean.toFixed(3));
  });
  const c = r.ui.controls, at = (k) => c.indexOf(k), head = c.findIndex((x) => x && x.heading === 'Noise reduction'), raw = c.findIndex((x) => x && x.heading === 'Raw');
  h.assert(head >= 0 && at('method') === head + 1 && at('auto') === head + 2 && at('luminance') === head + 3 && raw > at('colorDetail'), 'Method and the auto switch sit under Noise reduction: ' + JSON.stringify(c));
  h.assert(r.ui.method.label === 'Method' && r.ui.method.options.map((o) => o.value + ':' + o.label).join() === 'guided:Fast,nlmeans:Best quality' && r.ui.method.default === 'guided', 'method: ' + JSON.stringify(r.ui.method));
  h.assert(r.ui.auto.label === 'Match the photo\'s noise' && r.ui.auto.type === 'bool' && r.ui.auto.default === false, 'auto: ' + JSON.stringify(r.ui.auto));
  h.assert(r.ui.hidden.every(Boolean) && !/\u2014|\u2013/.test(r.ui.text), 'injected values are hidden; no dashes in the text');
  h.assert(r.ui.inj.join() === '0.0003,0.000002,0.68' && r.ui.none.join() === '0,0,0' && r.ui.bad.join() === '0,0,0', 'inject: ' + JSON.stringify([r.ui.inj, r.ui.none, r.ui.bad]));
  h.assert(r.ui.valid.ok && r.ui.valid.entry.p.nA === 3e-4 && r.ui.valid.entry.p.nB === 2e-6 && r.ui.valid.entry.p.nS === 0.68 && r.ui.valid.entry.p.method === 'nlmeans', 'validation keeps the injected values: ' + JSON.stringify(r.ui.valid.entry && r.ui.valid.entry.p));
  h.assert.noErrors(pg);
};

module.exports = cases;
