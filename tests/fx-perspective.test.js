'use strict';
/* Effect pack "perspective" (assets/js/fx/le-fx-perspective.js): the rotate-and-perspective effect, its homography
   (LE.fx.perspective.matrix), the line-segment detector and fit (LE.fx.perspective.analyze) and the action perspective.auto.
   Every picture is drawn in the page from known geometry, so the truth is known. */
const fx = require('./lib/fx');

const cases = {};
const png = (url) => Buffer.from(url.split(',')[1], 'base64');

/* In-page helpers. */
const PREP = `
  window.__cv = function (w, h, bg) { var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); x.fillStyle = bg || '#e9e6df'; x.fillRect(0, 0, w, h); return c; };
  /* A facade grid seen from below: "verticals" that meet at the vanishing point (vx, vy) above the picture, level cross lines. */
  window.__keystone = function (w, h, vx, vy) {
    var c = __cv(w, h), x = c.getContext('2d'), lines = [], yb = h - 30, yt = 40, i;
    function at(bx, y) { var t = (yb - y) / (yb - vy); return [bx + t * (vx - bx), y]; }
    x.strokeStyle = '#222'; x.lineWidth = 3; x.lineCap = 'butt';
    for (i = 0; i < 9; i++) { var bx = w * 0.14 + i * w * 0.09, a = at(bx, yb), b = at(bx, yt); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); lines.push([a[0], a[1], b[0], b[1]]); }
    for (i = 0; i < 7; i++) { var y = yt + i * (yb - yt) / 6, l = at(w * 0.14, y), r = at(w * 0.14 + 8 * w * 0.09, y); x.beginPath(); x.moveTo(l[0], y); x.lineTo(r[0], y); x.stroke(); }
    return { canvas: c, lines: lines };
  };
  /* Sky over land, the horizon turned by deg about the centre (positive: clockwise, it drops to the right), with speckle. */
  window.__horizon = function (w, h, deg) {
    var c = __cv(w, h, '#8fb7e8'), x = c.getContext('2d'), t = Math.tan(deg * Math.PI / 180), y0 = h / 2 - t * w / 2, y1 = h / 2 + t * w / 2, s = 7, i;
    x.fillStyle = '#2b5a3a'; x.beginPath(); x.moveTo(0, y0); x.lineTo(w, y1); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fill();
    function rnd() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }
    for (i = 0; i < 900; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.18)'; x.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 5); }
    return { canvas: c, line: [0, y0, w, y1] };
  };
  window.__apply = function (c, p, o) { return LE.fx.apply(c, Object.assign({ fx: [{ type: 'perspective', p: p }] }, o || {})); };
  window.__map = function (M, x, y) { var w = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / w, (M[3] * x + M[4] * y + M[5]) / w]; };
  /* degrees from the vertical (or with level: from the horizontal) of a segment after the matrix */
  window.__lean = function (M, l, level) { var a = __map(M, l[0], l[1]), b = __map(M, l[2], l[3]), dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]); return (level ? Math.atan2(dy, dx) : Math.atan2(dx, dy)) * 180 / Math.PI; };
  window.__alpha = function (c) { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, min = 255, clear = 0, n = d.length / 4; for (var i = 3; i < d.length; i += 4) { if (d[i] < min) min = d[i]; if (d[i] < 255) clear++; } return { min: min, clear: clear / n }; };
  /* the long segments the detector finds in a canvas, with their lean in degrees */
  window.__long = function (c, kind, minLen) {
    return LE.fx.perspective.analyze(c, kind === 'v' ? 'vertical' : 'horizontal').segments.filter(function (s) { return s.kind === kind && s.len >= minLen; }).map(function (s) {
      var dx = Math.abs(s.x2 - s.x1) * c.width, dy = Math.abs(s.y2 - s.y1) * c.height; return (kind === 'v' ? Math.atan2(dx, dy) : Math.atan2(dy, dx)) * 180 / Math.PI;
    });
  };
`;
async function page(browser, base, opts) {
  const pg = await fx.page(browser, base, opts);
  await pg.evaluate(PREP);
  return pg;
}
const STRONG = { rotate: 7, vertical: 40, horizontal: -25, shear: 10, focal: 28 };

cases['registry: perspective is described for the workspace and agents, its buttons name the action, the action is listed'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const FX = window.LE.fx, d = FX.describe('perspective'), a = FX.actions.get('perspective.auto');
    return { d, a, json: JSON.stringify(d), index: FX.describe().filter((e) => e.id === 'perspective')[0], defaults: FX.defaults('perspective'), sections: FX.UI.sections, api: Object.keys(FX.perspective), valid: FX.validate({ type: 'perspective', p: { rotate: 99, fit: 'nope', vertical: 12.34 } }) };
  });
  h.assert(r.d && r.d.group === 'geometry' && r.d.ui.section === 'Geometry' && r.d.space === 'linear' && r.sections.indexOf('Geometry') >= 0, 'registered in Geometry');
  h.assert.equal(Object.keys(r.d.params).join(), 'rotate,vertical,horizontal,shear,focal,fit,aspect', 'parameters');
  h.assert.equal(JSON.stringify(r.defaults), JSON.stringify({ rotate: 0, vertical: 0, horizontal: 0, shear: 0, focal: 28, fit: 'none', aspect: 1 }), 'defaults');
  Object.keys(r.d.params).forEach((k) => { const p = r.d.params[k]; h.assert(p.label && (p.type !== 'number' || (p.step > 0 && p.default >= p.min && p.default <= p.max)), k + ' schema'); });
  const buttons = r.d.ui.controls.filter((c) => c && c.action);
  h.assert.equal(buttons.map((b) => b.args.mode).join(), 'vertical,horizontal,full,rotate', 'four auto buttons');
  h.assert(buttons.every((b) => b.action === 'perspective.auto' && b.label), 'buttons are labelled and name the action');
  r.d.ui.controls.forEach((c) => h.assert(typeof c === 'string' ? !!r.d.params[c] : !!(c.heading || c.action || r.d.params[c.param]), 'control ' + JSON.stringify(c)));
  h.assert(r.a && r.a.needs.join() === 'image' && r.a.kind === 'apply' && r.a.args.mode, 'the action needs the image: ' + JSON.stringify(r.a));
  h.assert(r.d.agent.summary.length > 80 && r.d.agent.tips.length >= 4 && r.d.agent.example.type === 'perspective', 'agent description');
  h.assert(/below/i.test(r.d.agent.tips.join(' ')) && /horizon/i.test(r.d.agent.tips.join(' ')) && /facade/i.test(r.d.agent.tips.join(' ')) && /whiteboard/i.test(r.d.agent.tips.join(' ')), 'tips per situation');
  h.assert(r.json.length < 12000 && r.json.indexOf('function') < 0 && r.json.indexOf('—') < 0, 'plain data, ' + r.json.length + ' characters, no em dashes');
  h.assert(r.index && r.index.summary.length <= 140, 'in the index');
  h.assert(r.valid.entry.p.rotate === 45 && r.valid.entry.p.fit === 'none' && Math.abs(r.valid.entry.p.vertical - 12.34) < 1e-9, 'validation clamps and keeps fine values: ' + JSON.stringify(r.valid.entry.p));
  h.assert(r.api.indexOf('matrix') >= 0 && r.api.indexOf('analyze') >= 0, 'LE.fx.perspective helpers');
  h.assert.noErrors(pg);
};

cases['neutral at default: the effect with default values changes nothing, whatever fit and focal say'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const none = await fx.render(pg, { card: [256, 192], alpha: true });
  for (const p of [{}, { fit: 'auto', focal: 50 }, { fit: 'keep', focal: 14 }]) {
    const one = await fx.render(pg, { card: [256, 192], alpha: true, fx: [{ type: 'perspective', p }] });
    await fx.same(pg, none, one, 'default with ' + JSON.stringify(p), { max: 1, over: 0 });
  }
  const m = await pg.evaluate(() => ({ m: window.LE.fx.perspective.matrix({}, { w: 300, h: 200 }), r: window.LE.fx.get('perspective').radius(window.LE.fx.defaults('perspective'), 1, { w: 300, h: 200 }) }));
  h.assert.equal(m.m.join(), '1,0,0,0,1,0,0,0,1', 'identity matrix');
  h.assert.equal(m.r, 0, 'no reach');
  /* a whisker of rotation stays within a rounding step of the picture: the sampler has no half-pixel shift */
  const tiny = await fx.render(pg, { card: [256, 192], fx: [{ type: 'perspective', p: { rotate: 0.001 } }] });
  const flat = await fx.render(pg, { card: [256, 192] });
  const d = await fx.diff(pg, flat, tiny, 3);
  h.assert(d.mean < 0.05, 'rotate 0.001 is all but the picture itself (mean ' + d.mean + ')');
  h.assert.noErrors(pg);
};

cases['keystone: converging verticals are found by analyze("vertical") and come out vertical within 0.5 degree'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  for (const vx of [450, 640]) {
    const r = await pg.evaluate((vx) => {
      const P = window.LE.fx.perspective, k = __keystone(900, 600, vx, -1500), a = P.analyze(k.canvas, 'vertical');
      if (!a.p) return { a };
      const M = P.matrix(a.p, { w: 900, h: 600 }), I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      const out = __apply(k.canvas, a.p);
      return { a: { p: a.p, used: a.used, n: a.segments.length, ms: a.ms, message: a.message }, before: k.lines.map((l) => __lean(I, l)), after: k.lines.map((l) => __lean(M, l)), seen: __long(out, 'v', 0.12), alpha: __alpha(out), size: [out.width, out.height] };
    }, vx);
    const tag = 'vanishing point x ' + vx + ': ';
    h.assert(r.a.p, tag + 'lines found (' + r.a.message + ')');
    h.assert(r.a.p.vertical > 20 && r.a.p.vertical < 80 && r.a.p.fit === 'auto' && r.a.p.horizontal === 0 && r.a.p.shear === 0, tag + 'a vertical correction: ' + JSON.stringify(r.a.p));
    h.assert(vx === 450 ? Math.abs(r.a.p.rotate) < 0.3 : Math.abs(r.a.p.rotate) > 2, tag + 'rotation ' + r.a.p.rotate);
    h.assert(Math.max(...r.before) > 5, tag + 'the drawn lines lean up to ' + Math.max(...r.before).toFixed(2) + ' degrees');
    h.assert(Math.max(...r.after) < 0.5, tag + 'after the matrix every drawn vertical is vertical: worst ' + Math.max(...r.after).toFixed(3) + ' degrees');
    h.assert(r.seen.length >= 8 && Math.max(...r.seen) < 0.5, tag + 'in the rendered picture ' + r.seen.length + ' long verticals lean at most ' + Math.max(...r.seen).toFixed(3) + ' degrees');
    h.assert(r.a.used >= 9, tag + r.a.used + ' of ' + r.a.n + ' segments agree');
    h.assert.equal(r.size.join(), '900,600', 'size kept');
    h.assert.equal(r.alpha.min, 255, tag + 'fit auto leaves no transparent pixel');
  }
  h.assert.noErrors(pg);
};

cases['horizon: a horizon turned by 3 degrees is measured by mode "rotate" within 0.3 degree, speckle is ignored'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(() => {
    const P = window.LE.fx.perspective, out = {};
    [3, -3, 1.2].forEach((deg) => {
      const k = __horizon(800, 600, deg), a = P.analyze(k.canvas, 'rotate');
      out[deg] = { p: a.p, used: a.used, n: a.segments.length, message: a.message, level: a.p ? __lean(P.matrix(a.p, { w: 800, h: 600 }), k.line, true) : null, seen: a.p ? __long(__apply(k.canvas, a.p), 'h', 0.3) : [] };
    });
    return out;
  });
  for (const deg of [3, -3, 1.2]) {
    const o = r[deg];
    h.assert(o.p, deg + ': found (' + o.message + ')');
    h.assert(Math.abs(o.p.rotate + deg) < 0.3, deg + ' degrees: rotate ' + o.p.rotate);
    h.assert(o.p.vertical === 0 && o.p.horizontal === 0 && o.p.shear === 0 && o.p.fit === 'auto', deg + ': rotation only ' + JSON.stringify(o.p));
    h.assert(o.level < 0.3, deg + ': the horizon is level after the matrix (' + o.level.toFixed(3) + ')');
    h.assert(o.seen.length >= 1 && Math.max(...o.seen) < 0.3, deg + ': level in the rendered picture (' + o.seen.map((v) => v.toFixed(3)) + ')');
  }
  h.assert.noErrors(pg);
};

cases['fit: "auto" leaves no transparent pixel, "none" shows the empty corners, "keep" shows the whole picture'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate((STRONG) => {
    const P = window.LE.fx.perspective, out = [];
    const sets = [STRONG, { rotate: -12 }, { vertical: -70, focal: 18 }, { horizontal: 60, aspect: 1.4 }, { rotate: 3, vertical: 100, horizontal: 100, focal: 10 }, { shear: -60, rotate: 30, aspect: 0.6 }];
    [[320, 200], [200, 320], [256, 256]].forEach((sz) => {
      const src = __cv(sz[0], sz[1], '#c0392b');
      sets.forEach((p0) => {
        const res = {};
        ['auto', 'none', 'keep'].forEach((fit) => {
          const p = Object.assign({}, p0, { fit }), a = __alpha(__apply(src, p)), M = P.matrix(p, { w: sz[0], h: sz[1] });
          const corners = [[0, 0], [sz[0], 0], [sz[0], sz[1]], [0, sz[1]]].map((c) => __map(M, c[0], c[1]));
          /* the area of the warped picture as a share of the box (shoelace) */
          let area = 0; corners.forEach((c, i) => { const n = corners[(i + 1) % 4]; area += c[0] * n[1] - n[0] * c[1]; });
          res[fit] = { a, inside: corners.every((c) => c[0] > -0.01 && c[1] > -0.01 && c[0] < sz[0] + 0.01 && c[1] < sz[1] + 0.01), touch: corners.some((c) => Math.min(Math.abs(c[0]), Math.abs(c[1]), Math.abs(c[0] - sz[0]), Math.abs(c[1] - sz[1])) < 0.01), share: Math.abs(area) / 2 / (sz[0] * sz[1]) };
        });
        out.push({ sz, p: p0, res });
      });
    });
    return out;
  }, STRONG);
  r.forEach((o) => {
    const tag = o.sz.join('x') + ' ' + JSON.stringify(o.p) + ': ';
    h.assert.equal(o.res.auto.a.min, 255, tag + 'auto has no transparent pixel');
    h.assert(o.res.none.a.clear > 0.005, tag + 'without fit there are empty corners (' + o.res.none.a.clear.toFixed(4) + ')');
    h.assert(o.res.keep.inside && o.res.keep.touch, tag + 'keep holds all four corners inside the box and touches it');
    h.assert(Math.abs((1 - o.res.keep.a.clear) - o.res.keep.share) < 0.03, tag + 'keep draws the whole warped picture: ' + (1 - o.res.keep.a.clear).toFixed(3) + ' against ' + o.res.keep.share.toFixed(3));
  });
  h.assert.noErrors(pg);
};

cases['tiles: the same parameters give the same pixels in 128-pixel tiles as in one rectangle; radius is the true reach'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const sets = [Object.assign({ fit: 'auto' }, STRONG), { rotate: -9, vertical: -35, fit: 'none' }, { horizontal: 45, shear: 20, aspect: 1.2, fit: 'keep' }];
  for (const p of sets) {
    await pg.evaluate(() => { window.LE.fx.status().stats.tiles = 0; });
    const one = await fx.render(pg, { card: [512, 384], alpha: true, fx: [{ type: 'perspective', p }] });
    const t0 = await pg.evaluate(() => window.LE.fx.status().stats.tiles);
    const many = await fx.render(pg, { card: [512, 384], alpha: true, fx: [{ type: 'perspective', p }], tile: 128 });
    const t1 = await pg.evaluate(() => window.LE.fx.status().stats.tiles);
    await fx.same(pg, one, many, JSON.stringify(p) + ': one rectangle against 128-pixel tiles', { max: 2, over: 0.0005 });
    h.assert(t1 - t0 > 4, 'tiled for real (' + (t1 - t0) + ')');
    const again = await fx.render(pg, { card: [512, 384], alpha: true, fx: [{ type: 'perspective', p }] });
    await fx.same(pg, one, again, 'deterministic', { max: 0, over: 0 });
  }
  /* radius against a brute-force walk over every output pixel: never smaller, and not wastefully larger */
  const r = await pg.evaluate((sets) => {
    const P = window.LE.fx.perspective, def = window.LE.fx.get('perspective'), out = [];
    function inv(m) { const a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], hh = m[7], i = m[8], A = e * i - f * hh, B = f * g - d * i, C = d * hh - e * g, det = a * A + b * B + c * C; return [A / det, (c * hh - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * hh) / det, (a * e - b * d) / det]; }
    sets.forEach((p0) => {
      const p = Object.assign(window.LE.fx.defaults('perspective'), p0), W = 512, H = 384, I = inv(P.matrix(p, { w: W, h: H }));
      let max = 0;
      for (let y = 0; y <= H; y += 2) for (let x = 0; x <= W; x += 2) { const w = I[6] * x + I[7] * y + I[8]; if (w <= 0) continue; const sx = (I[0] * x + I[1] * y + I[2]) / w, sy = (I[3] * x + I[4] * y + I[5]) / w; if (sx < 0 || sy < 0 || sx > W || sy > H) continue; max = Math.max(max, Math.hypot(sx - x, sy - y)); }
      out.push({ p: p0, max, r1: def.radius(p, 1, { w: W, h: H }), r2: def.radius(p, 2, { w: W, h: H }), r3: def.radius(p, 1, { w: W * 3, h: H * 3 }) });
    });
    return out;
  }, sets);
  r.forEach((o) => {
    h.assert(o.r1 >= o.max + 2 && o.r1 <= o.max * 1.08 + 8, JSON.stringify(o.p) + ': radius ' + o.r1 + ' covers the largest displacement ' + o.max.toFixed(1) + ' closely');
    h.assert(Math.abs(o.r2 - 2 * o.r1) <= 6 && Math.abs(o.r3 - 3 * o.r1) <= 10, 'radius follows scale and box: ' + [o.r1, o.r2, o.r3]);
  });
  h.assert.noErrors(pg);
};

cases['one model at every size: the matrix is the same in box fractions, and a render at twice the size is the same picture'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const p = Object.assign({ fit: 'auto' }, STRONG);
  const r = await pg.evaluate((p) => {
    const P = window.LE.fx.perspective, a = P.matrix(p, { w: 300, h: 200 }), b = P.matrix(p, { w: 3000, h: 2000 });
    let worst = 0;
    [[0, 0], [1, 0], [1, 1], [0, 1], [0.3, 0.8], [0.5, 0.5]].forEach((f) => { const A = __map(a, f[0] * 300, f[1] * 200), B = __map(b, f[0] * 3000, f[1] * 2000); worst = Math.max(worst, Math.abs(A[0] / 300 - B[0] / 3000), Math.abs(A[1] / 200 - B[1] / 2000)); });
    const c = __map(a, 150, 100);
    /* a smooth picture at two sizes, the larger result reduced */
    function grad(w, hh) { const cv = __cv(w, hh), x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#103060'); g.addColorStop(0.5, '#e0a040'); g.addColorStop(1, '#f8f0e0'); x.fillStyle = g; x.fillRect(0, 0, w, hh); x.fillStyle = '#204020'; x.beginPath(); x.arc(w * 0.4, hh * 0.55, hh * 0.22, 0, 7); x.fill(); return cv; }
    const small = __apply(grad(240, 160), p), big = __apply(grad(480, 320), p), half = __cv(240, 160, '#000'), hx = half.getContext('2d');
    hx.clearRect(0, 0, 240, 160); hx.imageSmoothingQuality = 'high'; hx.drawImage(big, 0, 0, 240, 160);
    return { worst, centre: [c[0] - 150, c[1] - 100], small: small.toDataURL(), half: half.toDataURL() };
  }, p);
  h.assert(r.worst < 1e-9, 'matrix in box fractions differs by ' + r.worst);
  h.assert(Math.abs(r.centre[0]) < 1e-6 && Math.abs(r.centre[1]) < 1e-6, 'the centre stays at the centre');
  const d = await fx.diff(pg, png(r.small), png(r.half), 12);
  h.assert(d.over < 0.02 && d.mean < 1.5, 'the same picture at twice the size: mean ' + d.mean + ', ' + (d.over * 100).toFixed(2) + '% over 12');
  h.assert.noErrors(pg);
};

cases['action perspective.auto: answers with one fx.update for the entry, reads the layer crop, says so when there are no lines; fast enough'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async () => {
    const FX = window.LE.fx, P = FX.perspective, k = __keystone(900, 600, 450, -1500);
    const layer = { id: 'L1', type: 'image', w: 900, h: 600, fx: [{ id: 'e1', type: 'perspective', on: true, amount: 1, p: FX.defaults('perspective') }] };
    const v = await FX.actions.run('perspective.auto', { layer, entry: layer.fx[0], stack: layer.fx, image: k.canvas, args: { mode: 'vertical' } });
    const doc = { width: 900, height: 600, layers: [JSON.parse(JSON.stringify(layer))] }, applied = v.ops.length ? FX.ops.apply(doc, v.ops[0]) : null;
    const none = await FX.actions.run('perspective.auto', { layer, entry: layer.fx[0], stack: layer.fx, image: __cv(600, 400, '#777'), args: { mode: 'full' } });
    const noimg = await FX.actions.run('perspective.auto', { layer, entry: layer.fx[0], stack: layer.fx, args: { mode: 'rotate' } });
    /* speckle alone is not a line */
    const noise = __cv(700, 500, '#888'), nx = noise.getContext('2d'); let s = 3; function rnd() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }
    for (let i = 0; i < 6000; i++) { nx.fillStyle = 'rgb(' + [0, 0, 0].map(() => 60 + (rnd() * 150 | 0)) + ')'; nx.beginPath(); nx.arc(rnd() * 700, rnd() * 500, 1 + rnd() * 5, 0, 7); nx.fill(); }
    const speck = P.analyze(noise, 'vertical');
    /* the keystone picture inside a larger one, the layer cropped to it */
    const wide = __cv(1500, 900, '#e9e6df'), wx = wide.getContext('2d');
    wx.strokeStyle = '#222'; wx.lineWidth = 4; for (let i = 0; i < 12; i++) { wx.beginPath(); wx.moveTo(950 + i * 40, 20); wx.lineTo(1100 + i * 30, 880); wx.stroke(); }
    wx.drawImage(k.canvas, 0, 150);
    const cl = Object.assign({}, layer, { crop: { x: 0, y: 150 / 900, w: 900 / 1500, h: 600 / 900 } });
    const cropped = await FX.actions.run('perspective.auto', { layer: cl, entry: layer.fx[0], stack: layer.fx, image: wide, args: { mode: 'vertical' } });
    /* a facade seen from the side and from below, drawn through the model's own inverse: mode "full" brings it back */
    const truth = { rotate: 2.5, vertical: 30, horizontal: -22, shear: 0, focal: 28, fit: 'none' }, Mi = P.matrix(truth, { w: 900, h: 600 });
    function inv(m) { const a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], hh = m[7], i = m[8], A = e * i - f * hh, B = f * g - d * i, C = d * hh - e * g, det = a * A + b * B + c * C; return [A / det, (c * hh - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * hh) / det, (a * e - b * d) / det]; }
    const I = inv(Mi), fac = __cv(900, 600), fx2 = fac.getContext('2d'), vl = [], hl = [];
    fx2.strokeStyle = '#1a1a1a'; fx2.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { const x = 190 + i * 65, a = __map(I, x, 120), b = __map(I, x, 480); fx2.beginPath(); fx2.moveTo(a[0], a[1]); fx2.lineTo(b[0], b[1]); fx2.stroke(); vl.push([a[0], a[1], b[0], b[1]]); }
    for (let i = 0; i <= 6; i++) { const y = 120 + i * 60, a = __map(I, 190, y), b = __map(I, 710, y); fx2.beginPath(); fx2.moveTo(a[0], a[1]); fx2.lineTo(b[0], b[1]); fx2.stroke(); hl.push([a[0], a[1], b[0], b[1]]); }
    const full = P.analyze(fac, 'full'), Mf = full.p ? P.matrix(full.p, { w: 900, h: 600 }) : null;
    /* speed: a 1000-pixel picture full of lines and texture, the slowest mode, the best of three runs */
    const busy = __cv(1000, 667), bx = busy.getContext('2d'); bx.drawImage(fac, 0, 0, 1000, 667);
    for (let i = 0; i < 9000; i++) { bx.fillStyle = 'rgba(' + [0, 0, 0].map(() => rnd() * 255 | 0) + ',.35)'; bx.fillRect(rnd() * 1000, rnd() * 667, 1 + rnd() * 6, 1 + rnd() * 6); }
    const ms = []; let last = null; for (let i = 0; i < 3; i++) { last = P.analyze(busy, 'full'); ms.push(last.ms); }
    return { v, applied: applied && { ok: applied.ok, p: applied.doc.layers[0].fx[0].p }, none, noimg, speck: { p: speck.p, message: speck.message, n: speck.segments.length }, cropped, full: { p: full.p, used: full.used, v: Mf ? vl.map((l) => __lean(Mf, l)) : [90], h: Mf ? hl.map((l) => __lean(Mf, l, true)) : [90] }, ms, busy: { p: last.p, n: last.segments.length } };
  });
  h.assert(r.v.ok && r.v.ops.length === 1 && r.v.ops[0].op === 'fx.update' && r.v.ops[0].id === 'e1' && r.v.ops[0].layer === 'L1', 'one update: ' + JSON.stringify(r.v.ops));
  h.assert.equal(Object.keys(r.v.ops[0].p).sort().join(), 'fit,horizontal,rotate,shear,vertical', 'the patch');
  h.assert(r.v.ops[0].p.fit === 'auto' && r.v.ops[0].p.vertical > 20 && /lines\.$/.test(r.v.message), 'values and a message: ' + r.v.message);
  h.assert(r.applied && r.applied.ok && r.applied.p.vertical === r.v.ops[0].p.vertical && r.applied.p.focal === 28, 'the operation applies to a document as it is');
  h.assert(r.none.ok && r.none.ops.length === 0 && r.none.message === 'No straight lines found to straighten.', 'a flat picture: ' + JSON.stringify(r.none));
  h.assert(r.noimg.ok && r.noimg.ops.length === 0 && /no photo/.test(r.noimg.message), 'no picture: ' + r.noimg.message);
  h.assert(r.speck.p === null && r.speck.message === 'No straight lines found to straighten.', 'speckle gives no answer (' + r.speck.n + ' segments)');
  h.assert(r.cropped.ops.length === 1 && Math.abs(r.cropped.ops[0].p.vertical - r.v.ops[0].p.vertical) < 1.5 && Math.abs(r.cropped.ops[0].p.rotate - r.v.ops[0].p.rotate) < 0.2, 'the crop is what is analysed: ' + JSON.stringify(r.cropped.ops[0] && r.cropped.ops[0].p) + ' against ' + JSON.stringify(r.v.ops[0].p));
  h.assert(r.full.p && Math.max(...r.full.v) < 0.5 && Math.max(...r.full.h) < 0.5, 'mode full squares a facade seen from the side and below: verticals ' + Math.max(...r.full.v).toFixed(3) + ', horizontals ' + Math.max(...r.full.h).toFixed(3) + ' with ' + JSON.stringify(r.full.p));
  console.log('    perspective.auto on 1000 x 667, mode full: ' + r.ms.join(', ') + ' ms (' + r.busy.n + ' segments)');
  h.assert(Math.min(...r.ms) < 400, 'analysis of a 1000-pixel picture takes ' + Math.min(...r.ms) + ' ms');
  h.assert.noErrors(pg);
};

module.exports = cases;
