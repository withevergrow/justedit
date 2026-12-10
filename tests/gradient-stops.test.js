'use strict';
/* Colour stops on rich gradients (assets/js/le-gradients.js, "Colour stops" in docs/FORMAT-DESIGN.md): an optional
   `stops` array places each colour along the ramp, as in CSS. Without it nothing changes, down to the byte. The engine
   needs no DOM for this, so most cases run it in Node; the last ones check the scene and the file formats in the studio. */
const path = require('path');

const cases = {};
function grad() {
  const g = require(path.join(__dirname, '..', 'assets', 'js', 'le-gradients.js'));
  return g && g.pixels ? g : globalThis.LE.grad;
}
const same = (a, b) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
/* A plain left-to-right ramp: angle 0, no wave, so the pixel at share u of the width shows the ramp at u. */
const LIN = { kind: 'rich', type: 'linear', colors: ['#ff0000', '#00ff00', '#0000ff'], angle: 0, spread: 0, soft: 0.5, grain: 0, scale: 1, seed: 1 };
const W = 200, H = 4;
function at(px, u) { const x = Math.min(W - 1, Math.floor(u * W)), i = (W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; }
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= (tol == null ? 6 : tol));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

cases['clean: stops are kept when uneven, clamped and rounded, sorted with their colours, and dropped when unusable or simply even'] = async ({ h }) => {
  const G = grad();
  const base = { kind: 'rich', type: 'linear', colors: ['#111111', '#777777', '#eeeeee'], angle: 10, spread: 0.3, soft: 0.5, grain: 0.1, scale: 1, seed: 5 };
  const plain = G.clean(base);
  h.assert(!('stops' in plain), 'no stops unless given');
  const kept = G.clean(Object.assign({}, base, { stops: [0, 0.2, 1] }));
  h.assert.equal(JSON.stringify(kept.stops), '[0,0.2,1]', 'uneven stops kept');
  h.assert.equal(JSON.stringify(G.clean(kept)), JSON.stringify(kept), 'clean is stable');
  const rough = G.clean(Object.assign({}, base, { stops: [-3, 0.123456789, 7] }));
  h.assert.equal(JSON.stringify(rough.stops), '[0,0.1235,1]', 'clamped to 0..1, 4 decimals');
  const sorted = G.clean(Object.assign({}, base, { stops: [0.9, 0.1, 0.4] }));
  h.assert.equal(JSON.stringify(sorted.stops), '[0.1,0.4,0.9]', 'stops in rising order');
  h.assert.equal(sorted.colors.join(','), '#777777,#eeeeee,#111111', 'colours moved with their stops');
  /* dropped: wrong length, not numbers, a colour that did not pass, exactly even */
  [[0, 1], [0, 0.2, 0.5, 1], [0, 'x', 1], [0, null, 1], [0, NaN, 1], 'nope', { 0: 0 }].forEach((bad) => {
    h.assert.equal(JSON.stringify(G.clean(Object.assign({}, base, { stops: bad }))), JSON.stringify(plain), 'dropped: ' + JSON.stringify(bad));
  });
  const lost = G.clean(Object.assign({}, base, { colors: ['#111111', 'javascript:x', '#777777', '#eeeeee'], stops: [0, 0.1, 0.2, 1] }));
  h.assert(lost.colors.length === 3 && !('stops' in lost), 'a refused colour takes the stops with it');
  h.assert.equal(JSON.stringify(G.clean(Object.assign({}, base, { stops: [0, 0.5, 1] }))), JSON.stringify(plain), 'even stops are dropped: byte-for-byte the old gradient');
  h.assert.equal(JSON.stringify(G.clean(Object.assign({}, base, { stops: [0, 0.50004, 1] }))), JSON.stringify(plain), 'even within 1e-4');
  const four = G.clean(Object.assign({}, base, { colors: ['#000', '#444', '#888', '#ccc'], stops: [0, 0.3333, 0.6667, 1] }));
  h.assert(!('stops' in four), 'thirds rounded to 4 places count as even');
  const swapped = G.clean(Object.assign({}, base, { colors: ['#111111', '#eeeeee'], stops: [1, 0] }));
  h.assert(swapped.colors.join(',') === '#eeeeee,#111111' && !('stops' in swapped), 'out of order and even once sorted: colours reordered, stops dropped');
  /* every ready-made gradient is untouched by the new field */
  G.presets.concat(G.studioPresets).forEach((p) => { h.assert(!('stops' in G.clean(p.spec)), p.id + ' has no stops'); });
};

cases['render: without stops, and with exactly even stops, the bytes are the same; the cache key only grows when stops matter'] = async ({ h }) => {
  const G = grad();
  const list = ['linear-sunset', 'radial-glow', 'conic-candy', 'silk-champagne', 'metal-gold'].map((id) => G.preset(id)).filter(Boolean).map((p) => p.spec)
    .concat(G.presets.slice(0, 6).map((p) => p.spec), G.studioPresets.slice(0, 6).map((p) => p.spec));
  ['linear', 'radial', 'conic', 'swirl', 'silk', 'holo', 'glow', 'rings', 'mesh'].forEach((t) => list.push({ kind: 'rich', type: t, colors: ['#1b1f4b', '#e0668e', '#ffd9a0', '#3dd6c6'], angle: 30, spread: 0.4, soft: 0.5, grain: 0, scale: 1, seed: 9 }));
  h.assert(list.length >= 20, 'specs to compare: ' + list.length);
  list.forEach((spec) => {
    const baseline = G.pixels(spec, 96, 64), even = Object.assign({}, spec, { stops: G.stopsOf(spec) });
    h.assert.equal(even.stops.length, spec.colors.length, 'stopsOf gives one position per colour');
    h.assert(same(G.pixels(even, 96, 64), baseline), (spec.id || spec.type) + ': even stops draw the same bytes');
    h.assert.equal(G.key(even), G.key(spec), (spec.id || spec.type) + ': same cache key');
    h.assert.equal(G.css(even), G.css(spec), (spec.id || spec.type) + ': same CSS');
    h.assert.equal(JSON.stringify(G.clean(even)), JSON.stringify(G.clean(spec)), (spec.id || spec.type) + ': same document');
  });
  /* the key of a gradient without stops is the one it had before stops existed: ten fields */
  h.assert.equal(JSON.parse(G.key(LIN)).length, 10, 'key unchanged without stops');
  const a = Object.assign({}, LIN, { stops: [0, 0.2, 1] }), b = Object.assign({}, LIN, { stops: [0, 0.8, 1] });
  h.assert(G.key(a) !== G.key(LIN) && G.key(a) !== G.key(b), 'stops are part of the cache key');
};

cases['render: uneven stops move the colours along a linear gradient, flat before the first and after the last'] = async ({ h }) => {
  const G = grad();
  const plain = G.pixels(LIN, W, H);
  h.assert(near(at(plain, 0.5), [0, 255, 0]), 'even: green in the middle: ' + at(plain, 0.5));
  h.assert(near(at(plain, 0.001), [255, 0, 0], 6) && near(at(plain, 0.999), [0, 0, 255], 6), 'even: red to blue');
  const early = G.pixels(Object.assign({}, LIN, { stops: [0, 0.2, 1] }), W, H);
  h.assert(near(at(early, 0.2), [0, 255, 0], 14), 'green sits at 20%: ' + at(early, 0.2));
  const mid = at(early, 0.6);
  h.assert(mid[0] < 40 && mid[1] > 20 && mid[2] > 20 && !near(mid, [0, 255, 0], 30), 'the middle is now between green and blue: ' + mid);
  h.assert(!same(early, plain), 'a different picture');
  const late = G.pixels(Object.assign({}, LIN, { stops: [0, 0.8, 1] }), W, H);
  h.assert(near(at(late, 0.8), [0, 255, 0], 14), 'green sits at 80%: ' + at(late, 0.8));
  h.assert(at(late, 0.4)[0] > 60 && at(late, 0.4)[2] < 12, '40% is still between red and green: ' + at(late, 0.4));
  const inset = G.pixels(Object.assign({}, LIN, { stops: [0.3, 0.5, 0.7] }), W, H);
  [0.02, 0.15, 0.28].forEach((u) => h.assert(near(at(inset, u), [255, 0, 0]), 'flat red before the first stop at ' + u + ': ' + at(inset, u)));
  [0.72, 0.85, 0.98].forEach((u) => h.assert(near(at(inset, u), [0, 0, 255]), 'flat blue after the last stop at ' + u + ': ' + at(inset, u)));
  h.assert(near(at(inset, 0.5), [0, 255, 0], 14), 'green at 50%: ' + at(inset, 0.5));
  /* two stops at one place: a hard edge */
  const hard = G.pixels(Object.assign({}, LIN, { colors: ['#ff0000', '#ff0000', '#0000ff', '#0000ff'], stops: [0, 0.5, 0.5, 1] }), W, H);
  h.assert(near(at(hard, 0.45), [255, 0, 0]) && near(at(hard, 0.55), [0, 0, 255]), 'a hard edge at 50%: ' + at(hard, 0.45) + ' / ' + at(hard, 0.55));
  /* out-of-order stops draw as clean() would store them */
  const messy = Object.assign({}, LIN, { stops: [1, 0.2, 0] });
  h.assert(same(G.pixels(messy, W, H), G.pixels(G.clean(messy), W, H)), 'unsorted stops draw like the cleaned gradient');
};

cases['render: radial, conic and the other ramp shapes follow the stops; mesh ignores them'] = async ({ h }) => {
  const G = grad();
  const cols = ['#ff0000', '#00ff00', '#0000ff', '#ffee88'], S = 96;
  const mk = (t, stops) => Object.assign({ kind: 'rich', type: t, colors: cols, angle: 0, spread: 0, soft: 0.5, grain: 0, scale: 1, seed: 7 }, stops ? { stops } : {});
  ['linear', 'radial', 'conic', 'swirl', 'grainy', 'rings', 'arch', 'silk', 'dunes', 'metal', 'sunburst', 'vignette', 'clouds', 'leak', 'holo', 'glow'].forEach((t) => {
    h.assert(!same(G.pixels(mk(t, [0, 0.1, 0.2, 1]), S, S), G.pixels(mk(t), S, S)), t + ' follows the stops');
  });
  ['mesh', 'blobs', 'spot', 'stripes'].forEach((t) => { h.assert(same(G.pixels(mk(t, [0, 0.1, 0.2, 1]), S, S), G.pixels(mk(t), S, S)), t + ' ignores the stops'); });
  const px = (data, x, y) => { const i = (y * S + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  /* radial with stops: the user's order, first colour at the centre, last at the corners (soft 0.5 = a straight ramp) */
  const rad = G.pixels({ kind: 'rich', type: 'radial', colors: ['#0000ff', '#ff0000', '#ffffff'], stops: [0, 0.15, 1], angle: 0, spread: 0, soft: 0.5, grain: 0, scale: 1, seed: 3 }, S, S);
  const c = px(rad, S / 2, S / 2), corner = px(rad, 0, 0);
  h.assert(c[2] > 150 && c[2] > c[0] && c[1] < 90, 'first colour at the centre: ' + c);
  h.assert(corner[0] > 215 && corner[1] > 215 && corner[2] > 215, 'last colour at the corner: ' + corner);
  /* conic with stops: there and back, so where the turn closes (the right edge, angle 0, no swirl at spread 0.3) the
     first colour is flat on both sides of the join and nothing jumps */
  const con = G.pixels({ kind: 'rich', type: 'conic', colors: cols, stops: [0.1, 0.2, 0.3, 0.9], angle: 0, spread: 0.3, soft: 0, grain: 0, scale: 1, seed: 1 }, S, S);
  let worst = 0, run = 0, best = 0;
  for (let y = 0; y < S; y++) {
    const p = px(con, S - 1, y);
    if (y) { const q = px(con, S - 1, y - 1); worst = Math.max(worst, Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])); }
    run = p[0] > 200 && p[1] < 40 && p[2] < 40 ? run + 1 : 0; best = Math.max(best, run);
  }
  h.assert(best >= 12, 'the first colour is flat across the join: ' + best + ' pixels');
  h.assert(worst < 80, 'conic with stops has no hard seam (largest step down the right edge ' + worst + ')');
};

cases['css: linear, radial and conic write the stop positions; without stops the CSS is what it was'] = async ({ h }) => {
  const G = grad();
  h.assert.equal(G.css(LIN), 'background: linear-gradient(90deg, #ff0000 0%, #00ff00 50%, #0000ff 100%);', 'even linear unchanged');
  h.assert.equal(G.css(Object.assign({}, LIN, { stops: [0, 0.2, 1] })), 'background: linear-gradient(90deg, #ff0000 0%, #00ff00 20%, #0000ff 100%);');
  h.assert.equal(G.css(Object.assign({}, LIN, { stops: [0.125, 0.3333, 0.9] })), 'background: linear-gradient(90deg, #ff0000 12.5%, #00ff00 33.33%, #0000ff 90%);');
  const rad = { kind: 'rich', type: 'radial', colors: ['#000000', '#ffffff', '#808080'], angle: 0, spread: 0.2, soft: 0.5, grain: 0, scale: 1, seed: 1 };
  h.assert.equal(G.css(rad), 'background: radial-gradient(circle at 50% 50%, #ffffff 0%, #808080 50%, #000000 100%);', 'no stops: lightest first, as before');
  h.assert.equal(G.css(Object.assign({}, rad, { stops: [0, 0.7, 1] })), 'background: radial-gradient(circle at 50% 50%, #000000 0%, #ffffff 70%, #808080 100%);', 'stops: the user\'s order and positions');
  const con = Object.assign({}, LIN, { type: 'conic' });
  h.assert.equal(G.css(con), 'background: conic-gradient(from 90deg at 50% 50%, #ff0000, #00ff00, #0000ff, #00ff00, #ff0000);', 'even conic unchanged');
  h.assert.equal(G.css(Object.assign({}, con, { stops: [0, 0.2, 1] })), 'background: conic-gradient(from 90deg at 50% 50%, #ff0000 0%, #00ff00 10%, #0000ff 50%, #00ff00 90%, #ff0000 100%);', 'conic: out and back');
  h.assert.equal(G.css(Object.assign({}, con, { stops: [0.2, 0.4, 0.8] })), 'background: conic-gradient(from 90deg at 50% 50%, #ff0000 10%, #00ff00 20%, #0000ff 40%, #0000ff 60%, #00ff00 80%, #ff0000 90%);', 'conic: flat ends mirrored');
};

cases['editing: stopsOf, colorAt, addStop, removeStop, moveStop and reverse'] = async ({ h }) => {
  const G = grad();
  const base = G.clean(Object.assign({}, LIN, { palette: 'golden-hour', id: 'linear-sunset' }));
  const frozen = JSON.stringify(base);
  h.assert.equal(JSON.stringify(G.stopsOf(base)), '[0,0.5,1]', 'even positions when there are no stops');
  h.assert.equal(JSON.stringify(G.stopsOf(Object.assign({}, base, { colors: ['#000', '#111', '#222', '#333'] }))), '[0,0.3333,0.6667,1]');
  h.assert.equal(JSON.stringify(G.stopsOf(Object.assign({}, base, { stops: [0, 0.2, 1] }))), '[0,0.2,1]', 'its own stops');
  /* colorAt: the ramp under the pointer */
  h.assert.equal(G.colorAt(base, 0), '#ff0000'); h.assert.equal(G.colorAt(base, 0.5), '#00ff00'); h.assert.equal(G.colorAt(base, 1), '#0000ff');
  h.assert.equal(G.colorAt(base, -4), '#ff0000', 'clamped'); h.assert.equal(G.colorAt(base, 9), '#0000ff', 'clamped');
  const st = Object.assign({}, base, { stops: [0.2, 0.4, 0.9] });
  h.assert.equal(G.colorAt(st, 0.1), '#ff0000', 'flat before the first stop');
  h.assert(near(rgb(G.colorAt(st, 0.4)), [0, 255, 0], 4), 'the stop colour at its stop: ' + G.colorAt(st, 0.4));
  h.assert.equal(G.colorAt(st, 0.95), '#0000ff', 'flat after the last stop');
  h.assert(/^#[0-9a-f]{6}$/.test(G.colorAt(base, 0.25)) && G.colorAt(base, 0.25) !== '#ff0000' && G.colorAt(base, 0.25) !== '#00ff00', 'a mix between stops');
  /* colorAt agrees with the drawn picture */
  const row = G.pixels(st, W, H);
  [0.1, 0.3, 0.55, 0.7, 0.95].forEach((u) => h.assert(near(at(row, u + 0.5 / W), rgb(G.colorAt(st, u + 0.5 / W)), 6), 'colorAt matches the pixels at ' + u + ': ' + at(row, u) + ' vs ' + G.colorAt(st, u)));

  /* addStop */
  const added = G.addStop(base, 0.25);
  h.assert.equal(added.colors.length, 4); h.assert.equal(added.colors[1], G.colorAt(base, 0.25), 'the new stop has the colour that was there');
  h.assert.equal(JSON.stringify(added.stops), '[0,0.25,0.5,1]');
  h.assert(!added.palette && !added.id, 'no longer the named palette or preset');
  h.assert.equal(JSON.stringify(base), frozen, 'the input is not changed');
  h.assert.equal(JSON.stringify(G.addStop(base, 1).stops), '[0,0.5,1,1]', 'at the end: after the last');
  const two = G.clean(Object.assign({}, LIN, { colors: ['#000000', '#ffffff'] }));
  const mid = G.addStop(two, 0.5);
  h.assert(mid.colors.length === 3 && !('stops' in mid), 'a stop added in the even place leaves no stops field');
  let full = two; for (let i = 0; i < 12; i++) full = G.addStop(full, (i + 1) / 14);
  h.assert.equal(full.colors.length, 9, 'nine colours at most'); h.assert.equal(full.stops.length, 9);
  h.assert.equal(JSON.stringify(G.addStop(full, 0.5)), JSON.stringify(full), 'the tenth is refused');
  h.assert(full.stops.every((v, i) => i === 0 || v >= full.stops[i - 1]), 'stops stay in order');

  /* removeStop */
  const removed = G.removeStop(added, 1);
  h.assert.equal(removed.colors.join(','), base.colors.join(',')); h.assert(!('stops' in removed), 'back to even: no stops');
  const gone = G.removeStop(Object.assign({}, base, { stops: [0, 0.2, 1] }), 0);
  h.assert.equal(gone.colors.join(','), '#00ff00,#0000ff'); h.assert.equal(JSON.stringify(gone.stops), '[0.2,1]', 'the others stay where they were');
  h.assert.equal(G.removeStop(two, 0).colors.length, 2, 'two colours at least');
  h.assert.equal(G.removeStop(base, 7).colors.length, 3, 'no such stop: unchanged'); h.assert.equal(G.removeStop(base, -1).colors.length, 3);

  /* moveStop: clamped between its neighbours */
  h.assert.equal(JSON.stringify(G.moveStop(base, 1, 0.3).stops), '[0,0.3,1]');
  h.assert.equal(JSON.stringify(G.moveStop(base, 0, 0.3).stops), '[0.3,0.5,1]');
  h.assert.equal(JSON.stringify(G.moveStop(base, 0, 0.9).stops), '[0.5,0.5,1]', 'stops at its right neighbour');
  h.assert.equal(JSON.stringify(G.moveStop(base, 2, 0.1).stops), '[0,0.5,0.5]', 'stops at its left neighbour');
  h.assert.equal(JSON.stringify(G.moveStop(base, 1, 5).stops), '[0,1,1]');
  h.assert.equal(G.moveStop(base, 1, 0.9).colors.join(','), base.colors.join(','), 'the colours keep their order');
  h.assert(!('stops' in G.moveStop(G.moveStop(base, 1, 0.3), 1, 0.5)), 'moved back to even: no stops');
  h.assert.equal(G.moveStop(base, 1, 0.3).palette, 'golden-hour', 'same colours, same palette');
  h.assert.equal(JSON.stringify(G.moveStop(base, 4, 0.3)), JSON.stringify(G.clean(base)), 'no such stop: unchanged');

  /* reverse */
  const rev = G.reverse(Object.assign({}, base, { stops: [0, 0.2, 1] }));
  h.assert.equal(rev.colors.join(','), '#0000ff,#00ff00,#ff0000'); h.assert.equal(JSON.stringify(rev.stops), '[0,0.8,1]', 'stops mirrored');
  h.assert(!rev.palette, 'palette name dropped');
  h.assert(!('stops' in G.reverse(base)), 'no stops in, none out');
  h.assert.equal(JSON.stringify(G.reverse(G.reverse(Object.assign({}, base, { stops: [0.1, 0.2, 0.75] }))).stops), '[0.1,0.2,0.75]', 'twice is where it started');
  const a = G.pixels(Object.assign({}, LIN, { stops: [0, 0.2, 1] }), W, H), b = G.pixels(G.reverse(Object.assign({}, LIN, { stops: [0, 0.2, 1] })), W, H);
  [0.1, 0.2, 0.5, 0.9].forEach((u) => h.assert(near(at(a, u), at(b, 1 - u - 0.5 / W), 10), 'reversed picture is the mirror at ' + u + ': ' + at(a, u) + ' vs ' + at(b, 1 - u)));

  /* a mesh keeps its points in step with the colours, as withPalette does */
  const mesh = G.clean({ kind: 'rich', type: 'mesh', colors: ['#ff0000', '#00ff00', '#0000ff'], seed: 3, points: [{ x: 0.1, y: 0.1, color: '#ff0000' }, { x: 0.9, y: 0.2, color: '#00ff00' }, { x: 0.5, y: 0.9, color: '#0000ff' }] });
  const mr = G.reverse(mesh);
  h.assert.equal(mr.points.map((p) => p.color).join(','), '#0000ff,#00ff00,#ff0000', 'reverse recolours the points'); h.assert.equal(mr.points[0].x, 0.1, 'and leaves them in place');
  const ma = G.addStop(mesh, 0.25);
  h.assert.equal(ma.points.map((p) => p.color).join(','), ma.colors.slice(0, 3).join(','), 'addStop keeps point colours in step');
  h.assert.equal(G.removeStop(mesh, 0).points.map((p) => p.color).join(','), '#00ff00,#0000ff,#00ff00', 'removeStop too');

  /* withPalette and withType */
  const s3 = Object.assign({}, base, { stops: [0, 0.2, 1] });
  h.assert.equal(JSON.stringify(G.withPalette(s3, ['#111111', '#222222', '#333333'], null).stops), '[0,0.2,1]', 'same number of colours: stops kept');
  h.assert(!('stops' in G.withPalette(s3, ['#111111', '#222222'], null)), 'fewer colours: stops dropped');
  h.assert(!('stops' in G.withPalette(s3, ['#111111', '#222222', '#333333', '#444444'], null)), 'more colours: stops dropped');
  h.assert.equal(JSON.stringify(G.withType(s3, 'radial').stops), '[0,0.2,1]', 'another shape keeps the stops');
  h.assert.equal(JSON.stringify(G.randomColors(s3, 5).stops), '[0,0.2,1]', 'random colours keep the stops');
};

async function blank(h, browser, base) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.need(page, ['background', 'gradients']);
  await page.evaluate(() => window.LE.gradBoot.load(null));
  await page.waitForFunction(() => !!(window.LE.grad && window.LEStudioGradients), null, { timeout: 15000 });
  return page;
}

cases['scene: LE.Scene.richOf keeps stops, with the engine and before it has loaded'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const r = await page.evaluate(() => {
    const spec = { kind: 'rich', type: 'linear', colors: ['#ff0000', '#00ff00', '#0000ff'], stops: [0, 0.2, 1], angle: 0, spread: 0, soft: 0.5, grain: 0, scale: 1, seed: 1 };
    const full = LE.Scene.richOf(spec), even = LE.Scene.richOf(Object.assign({}, spec, { stops: [0, 0.5, 1] })), bad = LE.Scene.richOf(Object.assign({}, spec, { stops: [0, '<b>', 1, 4] }));
    const g = LE.grad; LE.grad = null;
    let early; try { early = LE.Scene.richOf(spec); } finally { LE.grad = g; }
    return { full, even, bad, early, later: LE.Scene.richOf(early), api: ['stopsOf', 'colorAt', 'addStop', 'removeStop', 'moveStop', 'reverse'].filter((k) => typeof g[k] !== 'function') };
  });
  h.assert.equal(JSON.stringify(r.full.stops), '[0,0.2,1]', 'kept by the full check');
  h.assert(!('stops' in r.even), 'even stops dropped'); h.assert(!('stops' in r.bad), 'unusable stops dropped');
  h.assert.equal(JSON.stringify(r.early.stops), '[0,0.2,1]', 'kept before le-gradients.js is here');
  h.assert.equal(JSON.stringify(r.later), JSON.stringify(r.full), 'and the same once it is');
  h.assert.equal(r.api.join(','), '', 'helpers are on LE.grad');
  h.assert.noErrors(page);
};

cases['format: a page background and a shape fill with stops survive the scene, .leproject and the open design format, and draw'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await h.need(page, ['design']);
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio, G = window.LE.grad;
    const bgSpec = G.moveStop(G.withType(G.preset(G.presets[0].id).spec, 'linear'), 1, 0.12);
    window.LEStudioGradients.applyPage(bgSpec);
    const sid = c.scene.add({ type: 'shape', shape: 'rect', x: 100, y: 100, w: 400, h: 300, fill: { type: 'solid', color: '#000000' } });
    const fillSpec = { kind: 'rich', type: 'radial', colors: ['#0000ff', '#ff0000', '#ffffff'], stops: [0, 0.15, 1], angle: 0, spread: 0, soft: 0.5, grain: 0, scale: 1, seed: 3 };
    window.LEStudioGradients.applyFill([sid], fillSpec);
    c.syncProject();
    const now = c.scene.toJSON();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    const text = LE.design.stringify(c.S.project, {}).text;
    const back = await LE.design.parse(text);
    await G.prepareDoc(now, 1);
    const cv = await c.scene.render(0.25, { includeBackground: true });
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4 * 11) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; lo = Math.min(lo, l); hi = Math.max(hi, l); }
    return { want: bgSpec.stops, now, project: p.pages[0], design: back.project.pages[0], errors: back.errors || [], json: JSON.parse(text).pages[0], range: hi - lo };
  });
  const fillOf = (pg) => pg.layers.filter((l) => l.fill && l.fill.type === 'rich').map((l) => l.fill.gradient)[0];
  h.assert(rt.want && rt.want.length >= 2 && rt.want[1] === 0.12, 'the stop was moved: ' + JSON.stringify(rt.want));
  [['scene', rt.now], ['.leproject', rt.project], ['design file', rt.design], ['design JSON', rt.json]].forEach(([name, pg]) => {
    h.assert.equal(JSON.stringify(pg.background.spec.stops), JSON.stringify(rt.want), name + ': page gradient keeps its stops');
    h.assert.equal(JSON.stringify(fillOf(pg).stops), '[0,0.15,1]', name + ': shape fill keeps its stops');
  });
  h.assert.equal(canon(rt.project.background), canon(rt.now.background), '.leproject keeps the page gradient whole');
  h.assert.equal(canon(rt.design.background), canon(rt.now.background), 'the design format keeps the page gradient whole');
  h.assert.equal(rt.errors.length, 0, 'the design file reads without errors: ' + JSON.stringify(rt.errors));
  h.assert(rt.range > 20, 'the page draws: ' + rt.range);
  h.assert.noErrors(page);
};

module.exports = cases;
