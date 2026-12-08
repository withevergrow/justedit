/* Combine shapes (assets/js/le-vector-bool.js, le-studio-combine.js, docs/VECTOR.md).
   Engine: LE.vector.boolean(op, shapes, opts) on paths in page coordinates, checked against analytic areas.
   UI: the toolbar Combine menu, the right-click entry, preview on hover, and what is left out. Asserts on the scene document. */
'use strict';

/* Geometry helpers, defined in the page as window.G (a function so Playwright can ship it). */
function GEOM() {
  const K = 0.5522847498;
  const G = window.G = {};
  G.circle = (cx, cy, r) => ({ closed: true, pts: [
    { x: cx + r, y: cy, hi: [cx + r, cy - K * r], ho: [cx + r, cy + K * r] },
    { x: cx, y: cy + r, hi: [cx + K * r, cy + r], ho: [cx - K * r, cy + r] },
    { x: cx - r, y: cy, hi: [cx - r, cy + K * r], ho: [cx - r, cy - K * r] },
    { x: cx, y: cy - r, hi: [cx - K * r, cy - r], ho: [cx + K * r, cy - r] }
  ] });
  G.poly = (pts) => ({ closed: true, pts: pts.map((p) => ({ x: p[0], y: p[1], hi: null, ho: null })) });
  G.rect = (x, y, w, h) => G.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  G.rot = (cx, cy, w, h, deg) => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return G.poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map((p) => [cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c]));
  };
  G.ngon = (cx, cy, r, n, phase) => G.poly(Array.from({ length: n }, (_, i) => { const t = (phase || 0) + i * 2 * Math.PI / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }));
  G.star = (cx, cy, R, r, n) => G.poly(Array.from({ length: n * 2 }, (_, i) => { const t = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return [cx + q * Math.cos(t), cy + q * Math.sin(t)]; }));
  G.area = (paths) => Math.abs(LE.vector.boolean.area(paths));
  G.op = (op, shapes) => LE.vector.boolean(op, shapes.map((s) => [s]));
  G.straight = (paths) => paths.every((p) => p.pts.every((q) => !q.hi && !q.ho));
}
const ready = async (page, h) => {
  await h.need(page, ['vector', 'vectorbool']);
  await page.evaluate(GEOM);
};
const within = (a, b, pct) => Math.abs(a - b) <= Math.abs(b) * pct / 100 + 1e-9;
const lens = (r, d) => 2 * r * r * Math.acos(d / (2 * r)) - (d / 2) * Math.sqrt(4 * r * r - d * d);

async function engine(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await ready(page, h);
  return page;
}

/* ---------- UI set-up ---------- */
const RED = { type: 'solid', color: '#E03131' }, BLUE = { type: 'solid', color: '#1C7ED6' };
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const redoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.redo.length);
const area = (page, id) => page.evaluate((i) => LE.vector.boolean.area(LE.vector.ofLayer(LEStudio.scene.layer(i))), id);
const toastText = (page) => page.evaluate(() => { const e = document.querySelector('#sx-toast span'); return e ? e.textContent : ''; });
async function blank(browser, base, h, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 0);
  await h.settle(page);
  await h.need(page, ['vector', 'vectorbool', 'combine']);
  return page;
}
/* filler (bottom), A (circle), B (circle, overlapping A), top (a small rect above both). Returns the ids. */
async function circles(page, h) {
  const ids = await h.addLayers(page, [
    { type: 'shape', shape: 'rect', name: 'Filler', x: 10, y: 10, w: 60, h: 60, fill: { type: 'solid', color: '#999999' } },
    { type: 'shape', shape: 'ellipse', name: 'A', x: 100, y: 100, w: 300, h: 300, fill: RED, opacity: 0.8 },
    { type: 'shape', shape: 'ellipse', name: 'B', x: 250, y: 100, w: 300, h: 300, fill: BLUE },
    { type: 'shape', shape: 'rect', name: 'Top', x: 700, y: 700, w: 80, h: 80, fill: { type: 'solid', color: '#222222' } }
  ]);
  return ids;
}
async function showToolbar(page, ids) {
  await page.evaluate((i) => window.LEStudio.scene.select(i), ids);
  await page.waitForSelector('#sx-tool [data-cmd="combine:menu"], #sx-tool [data-cmd="more"], #sx-tool [data-cmd="tbMore"]');
  await page.waitForTimeout(150);
}
/* The Combine button, from the toolbar or (when overflow hides it) from the More menu. */
async function combineButton(page, phone) {
  const direct = page.locator('#sx-tool [data-cmd="combine:menu"]').first();
  if ((await direct.count()) && (await direct.isVisible())) return direct;
  await page.locator(phone ? '#sx-tool [data-cmd="more"]' : '#sx-tool [data-cmd="tbMore"]').first().click();
  await page.waitForSelector('#sx-pop [data-cmd="combine:menu"]');
  return page.locator('#sx-pop [data-cmd="combine:menu"]').first();
}
async function openMenu(page, phone) {
  const b = await combineButton(page, phone);
  await (phone ? b.tap() : b.click());
  await page.waitForSelector('#sx-pop .sxc-menu', { state: 'visible' });
}
async function applyOp(page, op, phone) {
  await openMenu(page, phone);
  const o = page.locator('#sx-pop [data-op="' + op + '"]');
  await (phone ? o.tap() : o.click());
  await page.waitForTimeout(200);
}

const EXPECT = (r, d) => {
  const circ = Math.PI * r * r, L = lens(r, d);
  return { unite: 2 * circ - L, subtract: circ - L, intersect: L, exclude: 2 * circ - 2 * L };
};

module.exports = {
  /* ------------------------------ Engine ------------------------------ */
  'engine: two overlapping circles: unite, subtract, intersect, exclude match the analytic areas within 0.5%': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const r = 100, d = 100;
    const got = await page.evaluate(([r, d]) => {
      const a = G.circle(200, 200, r), b = G.circle(200 + d, 200, r), o = {};
      ['unite', 'subtract', 'intersect', 'exclude'].forEach((op) => { const p = G.op(op, [a, b]); o[op] = { area: G.area(p), loops: p.length }; });
      return o;
    }, [r, d]);
    const exp = EXPECT(r, d);
    Object.keys(exp).forEach((op) => h.assert(within(got[op].area, exp[op], 0.5), op + ' area ' + got[op].area + ' vs ' + exp[op]));
    h.assert.equal(got.unite.loops, 1, 'unite is one loop');
    h.assert.equal(got.subtract.loops, 1, 'subtract is one loop');
    h.assert.equal(got.intersect.loops, 1, 'intersect is one loop');
    h.assert.equal(got.exclude.loops, 2, 'exclude is two loops');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: two rectangles sharing a full edge unite into one loop with four straight corners; intersect is empty': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await page.evaluate(() => {
      const u = G.op('unite', [G.rect(0, 0, 100, 100), G.rect(100, 0, 100, 100)]);
      const i = G.op('intersect', [G.rect(0, 0, 100, 100), G.rect(100, 0, 100, 100)]);
      return { loops: u.length, pts: u[0] && u[0].pts.length, straight: G.straight(u), area: G.area(u), inter: i.length };
    });
    h.assert.equal(o.loops, 1, 'one loop');
    h.assert.equal(o.pts, 4, 'four corners (the shared edge leaves no extra points)');
    h.assert(o.straight, 'all straight');
    h.assert(within(o.area, 20000, 0.01), 'area ' + o.area);
    h.assert.equal(o.inter, 0, 'intersect of edge-sharing shapes is empty');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: a small shape inside a big one': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await page.evaluate(() => {
      const big = G.rect(0, 0, 300, 300), small = G.circle(150, 150, 50), r = {};
      ['unite', 'subtract', 'intersect', 'exclude'].forEach((op) => { const p = G.op(op, [big, small]); r[op] = { area: G.area(p), loops: p.length }; });
      return r;
    });
    const circ = Math.PI * 2500;
    h.assert.equal(o.subtract.loops, 2, 'subtract leaves a hole: 2 loops');
    h.assert(within(o.subtract.area, 90000 - circ, 0.5), 'subtract area ' + o.subtract.area);
    h.assert.equal(o.unite.loops, 1, 'unite is the big shape');
    h.assert(within(o.unite.area, 90000, 0.1), 'unite area ' + o.unite.area);
    h.assert(within(o.intersect.area, circ, 0.5), 'intersect equals the small shape ' + o.intersect.area);
    h.assert.equal(o.exclude.loops, 2, 'exclude also leaves a hole');
    h.assert(within(o.exclude.area, 90000 - circ, 0.5), 'exclude area ' + o.exclude.area);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: disjoint shapes': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await page.evaluate(() => {
      const a = G.rect(0, 0, 100, 100), b = G.circle(400, 400, 50);
      return { u: G.op('unite', [a, b]).length, i: G.op('intersect', [a, b]).length, s: G.area(G.op('subtract', [a, b])), x: G.op('exclude', [a, b]).length };
    });
    h.assert.equal(o.u, 2, 'unite keeps both loops');
    h.assert.equal(o.i, 0, 'intersect is empty');
    h.assert(within(o.s, 10000, 0.1), 'subtract keeps the bottom one: ' + o.s);
    h.assert.equal(o.x, 2, 'exclude keeps both');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: identical shapes': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await page.evaluate(() => {
      const mk = () => G.circle(200, 200, 100), r = {};
      ['unite', 'subtract', 'intersect', 'exclude'].forEach((op) => { const p = G.op(op, [mk(), mk()]); r[op] = { loops: p.length, area: G.area(p) }; });
      return r;
    });
    const circ = Math.PI * 10000;
    h.assert(o.unite.loops === 1 && within(o.unite.area, circ, 0.5), 'unite returns the shape: ' + JSON.stringify(o.unite));
    h.assert(o.intersect.loops === 1 && within(o.intersect.area, circ, 0.5), 'intersect returns the shape: ' + JSON.stringify(o.intersect));
    h.assert.equal(o.subtract.loops, 0, 'subtract is empty');
    h.assert.equal(o.exclude.loops, 0, 'exclude is empty');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: rotated rectangles, a star and a circle, three shapes at once, and a self-intersecting input': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await page.evaluate(() => {
      const out = {};
      /* two equal squares, one turned 45 degrees, same centre: the overlap is a regular octagon */
      const s = 200, sq = G.rect(100, 100, s, s), dia = G.rot(200, 200, s, s, 45);
      out.oct = { i: G.area(G.op('intersect', [sq, dia])), u: G.area(G.op('unite', [sq, dia])) };
      /* a five-point star and a circle: the identities must hold */
      const R = 150, r = 60, star = G.star(300, 300, R, r, 5), circ = G.circle(300, 330, 100);
      const A = G.area([star]), B = G.area([circ]);
      const I = G.area(G.op('intersect', [star, circ]));
      out.star = { A, B, I, u: G.area(G.op('unite', [star, circ])), s: G.area(G.op('subtract', [star, circ])), x: G.area(G.op('exclude', [star, circ])), analytic: 5 * R * r * Math.sin(Math.PI / 5) };
      /* three rectangles in a row, each overlapping the next by half */
      const a = G.rect(0, 0, 100, 100), b = G.rect(50, 0, 100, 100), c = G.rect(100, 0, 100, 100), three = {};
      ['unite', 'subtract', 'intersect', 'exclude'].forEach((op) => { three[op] = G.area(LE.vector.boolean(op, [[a], [b], [c]])); });
      out.three = three;
      /* a bow tie crosses itself; a figure of eight from curves too */
      let threw = null;
      try {
        const bow = G.poly([[0, 0], [100, 100], [100, 0], [0, 100]]);
        const p = G.op('unite', [bow, G.rect(20, 20, 60, 60)]);
        out.bow = { loops: p.length, area: G.area(p) };
        out.bow2 = G.op('subtract', [bow, G.circle(50, 50, 20)]).length;
      } catch (e) { threw = String(e && e.message || e); }
      out.threw = threw;
      return out;
    });
    h.assert(within(o.oct.i, 0.8284271 * 40000, 0.5), 'octagon ' + o.oct.i);
    h.assert(within(o.oct.u, 80000 - 0.8284271 * 40000, 0.5), 'octagon union ' + o.oct.u);
    h.assert(within(o.star.A, o.star.analytic, 0.1), 'star area ' + o.star.A + ' vs ' + o.star.analytic);
    h.assert(o.star.I > 0 && o.star.I < Math.min(o.star.A, o.star.B), 'star and circle overlap partly: ' + o.star.I);
    h.assert(within(o.star.u, o.star.A + o.star.B - o.star.I, 0.5), 'star unite ' + o.star.u);
    h.assert(within(o.star.s, o.star.A - o.star.I, 0.5), 'star subtract ' + o.star.s);
    h.assert(within(o.star.x, o.star.A + o.star.B - 2 * o.star.I, 0.5), 'star exclude ' + o.star.x);
    h.assert(within(o.three.unite, 20000, 0.1), 'three unite ' + o.three.unite);
    h.assert(within(o.three.subtract, 5000, 0.1), 'three subtract ' + o.three.subtract);
    h.assert(o.three.intersect < 1, 'three intersect is empty: ' + o.three.intersect);
    h.assert(within(o.three.exclude, 10000, 0.1), 'three exclude (odd cover) ' + o.three.exclude);
    h.assert(!o.threw, 'a self-intersecting input threw: ' + o.threw);
    h.assert(o.bow && o.bow.loops >= 1 && o.bow.area > 0, 'bow tie gives a result: ' + JSON.stringify(o.bow));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: timing (two 200-point shapes under 50 ms, ten 100-point shapes under 500 ms)': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const t = await page.evaluate(() => {
      const wob = (cx, cy, r, n, k) => G.poly(Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n, q = r * (1 + 0.12 * Math.sin(a * k)); return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }));
      const med = (f) => { const v = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); f(); v.push(performance.now() - t0); } v.sort((a, b) => a - b); return { first: v[0], median: v[2] }; };
      const two = [wob(300, 300, 150, 200, 5), wob(400, 320, 150, 200, 7)];
      const ten = Array.from({ length: 10 }, (_, i) => wob(200 + i * 55, 300 + (i % 3) * 40, 120, 100, 3 + (i % 4)));
      const r = {};
      r.two = med(() => G.op('unite', two));
      r.twoSub = med(() => G.op('subtract', two));
      r.ten = med(() => LE.vector.boolean('unite', ten.map((s) => [s])));
      r.tenLoops = LE.vector.boolean('unite', ten.map((s) => [s])).length;
      return r;
    });
    console.log('  engine timings (ms): two 200-point unite median ' + t.two.median.toFixed(1) + ', subtract median ' + t.twoSub.median.toFixed(1) + '; ten 100-point unite median ' + t.ten.median.toFixed(1) + ' (' + t.tenLoops + ' loop(s))');
    h.assert(t.two.median < 50, 'two 200-point shapes took ' + t.two.median.toFixed(1) + ' ms');
    h.assert(t.ten.median < 500, 'ten 100-point shapes took ' + t.ten.median.toFixed(1) + ' ms');
    h.assert.noErrors(page);
    await page.context().close();
  },

  /* ------------------------------ UI ------------------------------ */
  'ui: every operation from the toolbar menu replaces the two shapes with one vector layer, keeps the bottom fill and stack position, and one undo restores both': async ({ browser, base, h }) => {
    const exp = EXPECT(150, 150);
    for (const op of ['unite', 'subtract', 'intersect', 'exclude']) {
      const page = await blank(browser, base, h);
      const [filler, a, b, top] = await circles(page, h);
      const before = await h.doc(page);
      const posA = before.layers.findIndex((l) => l.id === a);
      await showToolbar(page, [a, b]);
      const u0 = await undoLen(page);
      const btn = await combineButton(page, false);
      h.assert.equal(await btn.getAttribute('aria-disabled'), null, 'the button is available');
      await applyOp(page, op);
      const d = await h.doc(page);
      h.assert.equal(d.layers.length, before.layers.length - 1, op + ': two layers became one');
      h.assert(!d.layers.some((l) => l.id === a || l.id === b), op + ': both originals are gone');
      const nl = d.layers.find((l) => l.type === 'shape' && l.shape === 'vector');
      h.assert(nl && nl.params && typeof nl.params.d === 'string' && nl.params.vw > 0 && nl.params.vh > 0, op + ': a vector layer with d, vw, vh');
      h.assert.equal(d.layers.findIndex((l) => l.id === nl.id), posA, op + ': it sits where the bottom shape was');
      h.assert.equal(d.layers[0].id, filler, op + ': the filler stays at the bottom');
      h.assert.equal(d.layers[d.layers.length - 1].id, top, op + ': the top layer stays on top');
      h.assert.equal(nl.fill.color, RED.color, op + ': the bottom layer fill is kept');
      h.assert.equal(nl.opacity, 0.8, op + ': the bottom layer opacity is kept');
      const ar = Math.abs(await area(page, nl.id));
      h.assert(within(ar, exp[op], 1), op + ': area ' + ar.toFixed(0) + ' vs ' + exp[op].toFixed(0));
      h.assert(/^Combined 2 shapes into one\./.test(await toastText(page)), op + ': confirmation says "' + (await toastText(page)) + '"');
      h.assert.equal((await h.selection(page))[0], nl.id, op + ': the new shape is selected');
      h.assert.equal(await undoLen(page), u0 + 1, op + ': one undo step');
      await h.key(page, 'z', { ctrl: true });
      h.assert(h.sameDoc(await h.doc(page), before), op + ': one undo restores both originals exactly');
      await h.key(page, 'z', { ctrl: true, shift: true });
      const r = await h.doc(page);
      h.assert(r.layers.length === before.layers.length - 1 && r.layers.some((l) => l.id === nl.id), op + ': redo combines again');
      h.assert.noErrors(page);
      await page.context().close();
    }
  },

  'ui: a rotated shape combines with the rest': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const ids = await h.addLayers(page, [
      { type: 'shape', shape: 'rect', name: 'Square', x: 200, y: 200, w: 300, h: 300, fill: RED },
      { type: 'shape', shape: 'rect', name: 'Diamond', x: 200, y: 200, w: 300, h: 300, rotation: 45, fill: BLUE }
    ]);
    const before = await h.doc(page);
    await showToolbar(page, ids);
    await applyOp(page, 'intersect');
    const d = await h.doc(page), nl = d.layers.find((l) => l.shape === 'vector');
    h.assert(nl && d.layers.length === before.layers.length - 1, 'one vector layer replaced the two');
    const ar = Math.abs(await area(page, nl.id));
    h.assert(within(ar, 0.8284271 * 90000, 1), 'octagon area ' + ar.toFixed(0) + ' vs ' + (0.8284271 * 90000).toFixed(0));
    await h.key(page, 'z', { ctrl: true });
    h.assert(h.sameDoc(await h.doc(page), before), 'undo restores the rotated shape exactly');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: a text layer in the selection is left out and the message says so': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [a, b] = (await circles(page, h)).slice(1, 3);
    const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hello there', font: 'Inter', size: 64, x: 100, y: 600, w: 600, h: 80 }]);
    await showToolbar(page, [a, b, t]);
    await openMenu(page);
    h.assert(/1 text is left out/.test(await page.locator('#sx-pop .sxc-note').innerText()), 'the menu note mentions the text: ' + await page.locator('#sx-pop .sxc-note').innerText());
    await page.locator('#sx-pop [data-op="unite"]').click();
    await page.waitForTimeout(200);
    const d = await h.doc(page);
    h.assert(d.layers.some((l) => l.id === t && l.type === 'text'), 'the text layer is still there');
    h.assert(!d.layers.some((l) => l.id === a || l.id === b), 'the two shapes combined');
    const msg = await toastText(page);
    h.assert(/^Combined 2 shapes into one\./.test(msg) && msg.includes('1 text was left out: only shapes can be combined.'), 'message: ' + msg);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: Intersect on shapes that do not overlap changes nothing and says so': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const ids = await h.addLayers(page, [
      { type: 'shape', shape: 'rect', x: 100, y: 100, w: 150, h: 150, fill: RED },
      { type: 'shape', shape: 'ellipse', x: 600, y: 600, w: 150, h: 150, fill: BLUE }
    ]);
    await showToolbar(page, ids);
    const before = await h.doc(page), u0 = await undoLen(page);
    await applyOp(page, 'intersect');
    h.assert(h.sameDoc(await h.doc(page), before), 'the design is unchanged');
    h.assert.equal(await undoLen(page), u0, 'no undo step');
    h.assert.equal(await toastText(page), 'These shapes do not overlap, so there is nothing to keep. Nothing was changed.', 'toast text');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: the right-click menu lists Combine shapes and applies the choice': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [, a, b] = await circles(page, h);
    await page.evaluate((i) => window.LEStudio.scene.select(i), [a, b]);
    await page.waitForTimeout(150);
    const before = await h.doc(page);
    const c = await h.centerOf(page, a);
    await page.mouse.click(c.x - 40, c.y, { button: 'right' });
    await page.waitForSelector('#sx-ctx .pk-menu-row');
    const row = page.locator('#sx-ctx .pk-menu-row').filter({ hasText: 'Combine shapes' }).first();
    await row.hover();
    await page.waitForSelector('.sx-ctx.is-sub [data-ctx-cmd="combine:subtract"]');
    const ops = await page.locator('.sx-ctx.is-sub [data-ctx-cmd^="combine:"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-ctx-cmd')));
    h.assert.equal(ops.join(','), 'combine:unite,combine:subtract,combine:intersect,combine:exclude', 'the four operations are listed');
    await page.locator('.sx-ctx.is-sub [data-ctx-cmd="combine:subtract"]').click();
    await page.waitForTimeout(200);
    const d = await h.doc(page), nl = d.layers.find((l) => l.shape === 'vector');
    h.assert(nl && d.layers.length === before.layers.length - 1, 'one vector layer replaced the two');
    const ar = Math.abs(await area(page, nl.id));
    h.assert(within(ar, EXPECT(150, 150).subtract, 1), 'subtract area ' + ar.toFixed(0));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: a locked shape is left out, with the sentence': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [, a, b] = await circles(page, h);
    const [lk] = await h.addLayers(page, [{ type: 'shape', shape: 'rect', name: 'Locked', x: 300, y: 300, w: 100, h: 100, fill: RED, locked: true }]);
    await showToolbar(page, [a, b, lk]);
    await applyOp(page, 'unite');
    const d = await h.doc(page);
    h.assert(d.layers.some((l) => l.id === lk), 'the locked shape is still there');
    h.assert(!d.layers.some((l) => l.id === a || l.id === b), 'the other two combined');
    const msg = await toastText(page);
    h.assert(msg.includes('1 locked shape was left out.'), 'message: ' + msg);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: a selected group is left out, with the sentence': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [, a, b] = await circles(page, h);
    const g = await h.addLayers(page, [
      { type: 'shape', shape: 'rect', name: 'G1', x: 500, y: 500, w: 80, h: 80, fill: RED },
      { type: 'shape', shape: 'rect', name: 'G2', x: 560, y: 560, w: 80, h: 80, fill: BLUE }
    ]);
    await page.evaluate((i) => { LEStudio.scene.select(i); LEStudio.cmd('group'); }, g);
    await page.waitForTimeout(150);
    const gid = (await h.doc(page)).layers.find((l) => l.type === 'group').id;
    await showToolbar(page, [a, b, gid]);
    await applyOp(page, 'unite');
    const d = await h.doc(page);
    h.assert(d.layers.some((l) => l.id === gid), 'the group is still there');
    h.assert(!d.layers.some((l) => l.id === a || l.id === b), 'the two shapes combined');
    const msg = await toastText(page);
    h.assert(msg.includes('1 group was left out: ungroup first to combine what is inside.'), 'message: ' + msg);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: pointing at a menu option previews it without an undo step, and leaving restores the document': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [, a, b] = await circles(page, h);
    await showToolbar(page, [a, b]);
    await openMenu(page);
    const before = await h.doc(page), u0 = await undoLen(page);
    await page.locator('#sx-pop [data-op="intersect"]').hover();
    await page.waitForFunction(() => window.LEStudioCombine.previewing() === 'intersect');
    const during = await h.doc(page);
    h.assert(during.layers.length !== before.layers.length || !h.sameDoc(during, before), 'the canvas shows the result while pointing');
    h.assert.equal(await undoLen(page), u0, 'no undo step while previewing');
    await page.locator('#sx-pop [data-op="subtract"]').hover();
    await page.waitForFunction(() => window.LEStudioCombine.previewing() === 'subtract');
    h.assert.equal(await undoLen(page), u0, 'still no undo step after moving to another option');
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => window.LEStudioCombine.previewing() === null);
    h.assert(h.sameDoc(await h.doc(page), before), 'leaving the menu restores the document exactly');
    h.assert.equal(await undoLen(page), u0, 'no undo step after leaving');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: keyboard: Enter on the Combine button opens the menu and Enter on an option applies it': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [, a, b] = await circles(page, h);
    await showToolbar(page, [a, b]);
    const before = await h.doc(page);
    const btn = await combineButton(page, false);
    await btn.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#sx-pop .sxc-menu', { state: 'visible' });
    const opt = page.locator('#sx-pop [data-op="unite"]');
    await opt.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('data-op') === 'unite');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    const d = await h.doc(page), nl = d.layers.find((l) => l.shape === 'vector');
    h.assert(nl && d.layers.length === before.layers.length - 1, 'Enter applied Unite: one vector layer replaced the two');
    const ar = Math.abs(await area(page, nl.id));
    h.assert(within(ar, EXPECT(150, 150).unite, 1), 'unite area ' + ar.toFixed(0));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui: a single shape selected shows an unavailable button that says why': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [, a, b] = await circles(page, h);
    const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hello', font: 'Inter', size: 64, x: 100, y: 600, w: 400, h: 80 }]);
    await showToolbar(page, [a, t]);
    const btn = await combineButton(page, false);
    h.assert.equal(await btn.getAttribute('aria-disabled'), 'true', 'aria-disabled');
    h.assert(/is-off/.test(await btn.getAttribute('class')), 'class is-off');
    await btn.click({ force: true });   /* aria-disabled makes Playwright wait for "enabled" */
    await page.waitForSelector('#sx-pop .sxc-why');
    h.assert(/two or more shapes/.test(await page.locator('#sx-pop .sxc-why').innerText()), 'the reason is shown');
    h.assert.noErrors(page);
    await page.context().close();
  },

  /* ------------------------------ Phone ------------------------------ */
  'ui phone 390x844: Combine is reachable and Unite works by tap': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h, 'phone');
    const [, a, b] = await circles(page, h);
    const before = await h.doc(page);
    await showToolbar(page, [a, b]);
    await applyOp(page, 'unite', true);
    const d = await h.doc(page), nl = d.layers.find((l) => l.shape === 'vector');
    h.assert(nl && d.layers.length === before.layers.length - 1, 'one vector layer replaced the two');
    const ar = Math.abs(await area(page, nl.id));
    h.assert(within(ar, EXPECT(150, 150).unite, 1), 'unite area ' + ar.toFixed(0));
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'ui phone 360 wide: Combine is reachable and Unite works by tap': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h, 'small');
    const [, a, b] = await circles(page, h);
    const before = await h.doc(page);
    await showToolbar(page, [a, b]);
    h.assert(await h.noOverflow(page), 'no sideways scroll with the Combine button showing');
    await applyOp(page, 'unite', true);
    const d = await h.doc(page), nl = d.layers.find((l) => l.shape === 'vector');
    h.assert(nl && d.layers.length === before.layers.length - 1, 'one vector layer replaced the two');
    h.assert(await h.noOverflow(page), 'no sideways scroll after combining');
    h.assert.noErrors(page);
    await page.context().close();
  }
};
