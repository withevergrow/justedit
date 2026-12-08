/* The pen tool and Edit points (assets/js/le-studio-pen.js, docs/VECTOR.md): a smoke set with real pointer events.
   Commands: penStart, editPoints, toVector. window.LEStudioPen.state() → { mode: 'pen' | 'pts' | null, points, id, selected }.
   On the canvas: .sxv-ov[data-mode] is the pointer surface, .sxv-a the points (button[data-k="path:index"] while editing),
   .sxv-k the handles (button[data-k][data-side="hi|ho"]), .sxv-bar [data-act] the bar's buttons. */
'use strict';

/* A page point → where it is on screen. */
const at = (page, x, y) => page.evaluate(([px, py]) => {
  const c = window.LEStudio, r = c.scene.pageRect(), d = c.doc();
  return { x: r.left + px / d.width * r.width, y: r.top + py / d.height * r.height };
}, [x, y]);
const click = async (page, x, y) => { const p = await at(page, x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(40); };
const state = (page) => page.evaluate(() => (window.LEStudioPen ? window.LEStudioPen.state() : { mode: null }));
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
/* The layer's outline in page coordinates: [{ closed, pts: [{ x, y, hi, ho }] }]. */
const outline = (page, id) => page.evaluate((i) => window.LE.vector.ofLayer(window.LEStudio.scene.layer(i)), id);
const flat = (page, id) => page.evaluate((i) => window.LE.vector.flatten(window.LE.vector.ofLayer(window.LEStudio.scene.layer(i)), 0.1), id);
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 0.06 : tol);
const hasPoint = (paths, x, y, tol) => paths.some((p) => p.pts.some((a) => near(a.x, x, tol) && near(a.y, y, tol)));
/* The farthest any point of polyline set A lies from polyline set B. */
function apart(A, B) {
  const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]); };
  let worst = 0;
  A.forEach((pa) => pa.pts.forEach((p) => {
    let best = Infinity;
    B.forEach((pb) => { const n = pb.pts.length, m = pb.closed ? n : n - 1; for (let i = 0; i < m; i++) best = Math.min(best, seg(p, pb.pts[i], pb.pts[(i + 1) % n])); });
    worst = Math.max(worst, best);
  }));
  return worst;
}
async function startPen(page) {
  await page.evaluate(() => window.LEStudio.cmd('penStart'));
  await page.waitForFunction(() => window.LEStudioPen && window.LEStudioPen.state().mode === 'pen', null, { timeout: 15000 });
  await page.waitForSelector('.sxv-bar [data-act="done"]');
}
async function editPoints(page, id) {
  await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.cmd('editPoints'); }, id);
  await page.waitForFunction(() => window.LEStudioPen && window.LEStudioPen.state().mode === 'pts', null, { timeout: 15000 });
  await page.waitForTimeout(60);
}
async function blank(browser, base, h, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 0);
  await h.settle(page);
  return page;
}
const RECT = { type: 'shape', shape: 'rect', name: 'Box', x: 200, y: 300, w: 400, h: 300, fill: { type: 'solid', color: '#3F67D9' } };
/* A vector rectangle: 400 by 300 at (200, 300), four corner points. */
const POLY = { type: 'shape', shape: 'vector', name: 'Poly', x: 200, y: 300, w: 400, h: 300, params: { d: 'M0 0L400 0L400 300L0 300Z', vw: 400, vh: 300 }, fill: { type: 'solid', color: '#3F67D9' } };

module.exports = {
  'pen: three clicks and the first point make a closed, filled vector shape in one undo step': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const before = (await h.doc(page)).layers.length, u0 = await undoLen(page);
    await startPen(page);
    await click(page, 300, 400); await click(page, 700, 400); await click(page, 500, 750);
    h.assert.equal((await state(page)).points, 3, 'three points placed');
    h.assert.equal((await h.doc(page)).layers.length, before, 'nothing is in the document until the path is finished');
    await click(page, 300, 400);
    const d = await h.doc(page), l = d.layers[d.layers.length - 1];
    h.assert.equal(d.layers.length, before + 1, 'one layer added');
    h.assert(l.type === 'shape' && l.shape === 'vector', 'a vector shape layer');
    h.assert(/Z\s*$/.test(l.params.d), 'the path is closed: ' + l.params.d);
    h.assert(l.fill && l.fill.type === 'solid', 'a closed shape is filled');
    const paths = await outline(page, l.id);
    h.assert(paths.length === 1 && paths[0].closed && paths[0].pts.length === 3, 'three anchors');
    h.assert(hasPoint(paths, 300, 400, 2.5) && hasPoint(paths, 700, 400, 2.5) && hasPoint(paths, 500, 750, 2.5), 'the anchors are where the clicks were');
    h.assert(near(l.x, 300, 2.5) && near(l.y, 400, 2.5) && near(l.w, 400, 4) && near(l.h, 350, 4), 'the box hugs the outline');
    h.assert.equal(await undoLen(page), u0 + 1, 'one undo step');
    h.assert.equal((await state(page)).mode, 'pen', 'the pen stays up for the next shape');
    await page.locator('.sxv-bar [data-act="done"]').click();
    h.assert.equal((await state(page)).mode, null, 'Done puts the pen down');
    h.assert.equal((await h.selection(page))[0], l.id, 'the new shape is selected');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'pen: press and drag makes a curve; Enter finishes an open line with a stroke and no fill; Backspace removes a point': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const before = (await h.doc(page)).layers.length;
    await startPen(page);
    await click(page, 250, 500);
    await h.drag(page, await at(page, 500, 350), await at(page, 600, 350));
    await click(page, 800, 500);
    await click(page, 900, 700);
    await page.keyboard.press('Backspace');
    h.assert.equal((await state(page)).points, 3, 'Backspace removed the last point');
    await page.keyboard.press('Enter');
    const d = await h.doc(page), l = d.layers[d.layers.length - 1];
    h.assert.equal(d.layers.length, before + 1, 'one layer added');
    h.assert(l.shape === 'vector' && /C/.test(l.params.d) && !/Z/.test(l.params.d), 'an open path with a curve: ' + l.params.d);
    h.assert(l.fill && l.fill.type === 'none', 'no fill');
    h.assert(l.stroke && l.stroke.width > 0, 'a stroke');
    const paths = await outline(page, l.id);
    h.assert(paths[0].pts.length === 3 && !paths[0].closed, 'three anchors, open');
    const mid = paths[0].pts[1];
    h.assert(mid.hi && mid.ho && near(mid.ho[0], 600, 4) && near(mid.hi[0], 400, 4), 'the dragged point has mirrored handles');
    await page.keyboard.press('Escape');
    h.assert.equal((await state(page)).mode, null, 'Esc with nothing drawn puts the pen down');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: a rectangle becomes a vector in place; dragging one point moves only it, the box hugs, and one undo takes it all back': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [RECT]);
    const u0 = await undoLen(page);
    await editPoints(page, id);
    let l = (await h.doc(page)).layers.find((x) => x.id === id);
    h.assert.equal(l.shape, 'vector', 'converted to a vector shape');
    h.assert(l.x === 200 && l.y === 300 && l.w === 400 && l.h === 300 && l.name === 'Box' && l.fill.color === '#3F67D9', 'same box, name and fill');
    h.assert.equal(await page.locator('.sxv-a').count(), 4, 'four points shown');
    await h.drag(page, await at(page, 600, 600), await at(page, 700, 650));
    l = (await h.doc(page)).layers.find((x) => x.id === id);
    const paths = await outline(page, id);
    h.assert(hasPoint(paths, 200, 300) && hasPoint(paths, 600, 300) && hasPoint(paths, 200, 600), 'the other points did not move');
    h.assert(hasPoint(paths, 700, 650, 2.5), 'the dragged point is where it was dropped');
    h.assert(near(l.x, 200) && near(l.y, 300) && near(l.w, 500, 3) && near(l.h, 350, 3), 'the box hugs the new outline');
    h.assert.equal(await undoLen(page), u0 + 1, 'turning it into a vector and the first drag are one undo step');
    await h.key(page, 'z', { ctrl: true });
    l = (await h.doc(page)).layers.find((x) => x.id === id);
    h.assert(l.shape === 'rect' && l.w === 400 && l.h === 300, 'undo brings the rectangle back');
    h.assert.equal((await state(page)).mode, 'pts', 'still editing after undo');
    h.assert.equal(await page.locator('.sxv-a').count(), 4, 'the points are drawn from the document again');
    await page.locator('.sxv-bar [data-act="done"]').click();
    h.assert.equal((await state(page)).mode, null, 'Done leaves editing');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: leaving without an edit leaves the shape and history as they were': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [RECT]);
    const u0 = await undoLen(page);
    await editPoints(page, id);
    await page.keyboard.press('Escape');
    h.assert.equal((await state(page)).mode, null, 'Esc leaves editing');
    const l = (await h.doc(page)).layers.find((x) => x.id === id);
    h.assert.equal(l.shape, 'rect', 'still a rectangle');
    h.assert.equal(await undoLen(page), u0, 'no undo step left behind');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: a click on the outline adds a point without changing the shape; corner and smooth; delete': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [{ type: 'shape', shape: 'ellipse', x: 250, y: 300, w: 500, h: 360, fill: { type: 'solid', color: '#3F67D9' } }]);
    await editPoints(page, id);
    const before = await flat(page, id), n0 = (await state(page)).points;
    /* a point on the ellipse at 45°, away from its anchors */
    const a = Math.PI / 4, px = 500 + 250 * Math.cos(a), py = 480 + 180 * Math.sin(a);
    let u = await undoLen(page);
    await click(page, px, py);
    h.assert.equal((await state(page)).points, n0 + 1, 'one point added');
    h.assert((await apart(await flat(page, id), before)) < 0.5 && (await apart(before, await flat(page, id))) < 0.5, 'the outline did not change');
    h.assert.equal(await undoLen(page), u, 'adding the first point joins the conversion: still one step');
    const sel = (await state(page)).selected;
    h.assert.equal(sel.length, 1, 'the new point is selected');
    u = await undoLen(page);
    await page.locator('.sxv-bar [data-act="corner"]').click();
    let pt = await page.evaluate(([i, k]) => { const s = k.split(':'); return window.LE.vector.ofLayer(window.LEStudio.scene.layer(i))[+s[0]].pts[+s[1]]; }, [id, sel[0]]);
    const onIt = (hd) => !hd || Math.hypot(hd[0] - pt.x, hd[1] - pt.y) < 0.02;   /* a straight side of a curve is written with the handle on the anchor */
    h.assert(onIt(pt.hi) && onIt(pt.ho), 'Corner removes the handles');
    h.assert.equal(await undoLen(page), u + 1, 'Corner is one undo step');
    await page.locator('.sxv-bar [data-act="smooth"]').click();
    pt = await page.evaluate(([i, k]) => { const s = k.split(':'); return window.LE.vector.ofLayer(window.LEStudio.scene.layer(i))[+s[0]].pts[+s[1]]; }, [id, sel[0]]);
    h.assert(pt.hi && pt.ho && Math.hypot(pt.hi[0] - pt.x, pt.hi[1] - pt.y) > 5 && Math.hypot(pt.ho[0] - pt.x, pt.ho[1] - pt.y) > 5, 'Smooth gives it handles');
    h.assert.equal(await undoLen(page), u + 2, 'Smooth is one undo step');
    await page.keyboard.press('Delete');
    h.assert.equal((await state(page)).points, n0, 'Delete removes the selected point');
    h.assert.equal(await undoLen(page), u + 3, 'Delete is one undo step');
    h.assert((await h.doc(page)).layers.some((x) => x.id === id), 'the layer is still there');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: a rotated shape edits where the pointer is': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [Object.assign({}, RECT, { rotation: 30 })]);
    await editPoints(page, id);
    const p0 = await outline(page, id);
    const pts = p0[0].pts, far = pts.reduce((m, a) => (a.x + a.y > m.x + m.y ? a : m), pts[0]);
    const others = pts.filter((a) => a !== far);
    await h.drag(page, await at(page, far.x, far.y), await at(page, far.x + 90, far.y + 40));
    const p1 = await outline(page, id), l = (await h.doc(page)).layers.find((x) => x.id === id);
    h.assert.equal(l.rotation, 30, 'the rotation stays');
    h.assert(others.every((a) => hasPoint(p1, a.x, a.y, 0.08)), 'the other points stayed where they were on the page');
    h.assert(hasPoint(p1, far.x + 90, far.y + 40, 2.5), 'the dragged point followed the pointer');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'phone: the pen draws with taps, the bars fit and nothing scrolls sideways': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h, 'small');
    const before = (await h.doc(page)).layers.length;
    await startPen(page);
    const tap = async (x, y) => { const p = await at(page, x, y); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(450); };
    await tap(300, 450); await tap(760, 450); await tap(540, 820);
    h.assert.equal((await state(page)).points, 3, 'three taps, three points');
    await page.locator('.sxv-bar [data-act="close"]').tap();
    const d = await h.doc(page), l = d.layers[d.layers.length - 1];
    h.assert(d.layers.length === before + 1 && l.shape === 'vector' && /Z\s*$/.test(l.params.d), 'Close shape adds the closed shape');
    const fits = () => page.evaluate(() => { const r = document.querySelector('.sxv-bar').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 0.5 && [...document.querySelectorAll('.sxv-bar .sxv-btn')].every((b) => b.offsetHeight >= 44); });
    h.assert(await fits(), 'the pen bar fits the screen with 44 px buttons');
    await page.locator('.sxv-bar [data-act="done"]').tap();
    await editPoints(page, l.id);
    h.assert(await fits(), 'the Edit points bar fits the screen with 44 px buttons');
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'pen: Alt breaks the handle pair and Shift snaps the angle to 15 degree steps': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await startPen(page);
    await click(page, 200, 400);
    /* Alt: only the leaving handle follows the pointer */
    const a = await at(page, 500, 500), b = await at(page, 640, 500);
    await page.mouse.move(a.x, a.y); await page.mouse.down();
    await page.keyboard.down('Alt');
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.mouse.up(); await page.keyboard.up('Alt');
    /* Shift: a handle dragged to about 34 degrees lands on 30 */
    const c1 = await at(page, 800, 600), c2 = await at(page, 860, 640);
    await page.mouse.move(c1.x, c1.y); await page.mouse.down();
    await page.keyboard.down('Shift');
    await page.mouse.move(c2.x, c2.y, { steps: 6 });
    await page.mouse.up(); await page.keyboard.up('Shift');
    /* Shift on a click: the side stays on a 15 degree line from the last point (about 6 degrees becomes 0) */
    await page.keyboard.down('Shift');
    await click(page, 1000, 620);
    await page.keyboard.up('Shift');
    await page.keyboard.press('Enter');
    const d = await h.doc(page), l = d.layers[d.layers.length - 1];
    const pts = (await outline(page, l.id))[0].pts;
    h.assert.equal(pts.length, 4, 'four points');
    const m = pts[1];
    h.assert(m.ho && near(m.ho[0], 640, 4) && near(m.ho[1], 500, 4), 'Alt: the leaving handle is where it was dragged');
    h.assert(!m.hi || Math.hypot(m.hi[0] - m.x, m.hi[1] - m.y) < 0.5, 'Alt: no mirrored handle on the arriving side');
    const s = pts[2], ang = Math.atan2(s.ho[1] - s.y, s.ho[0] - s.x) * 180 / Math.PI;
    h.assert(near(ang, 30, 1), 'Shift: the handle angle snapped to 30 degrees, got ' + ang);
    h.assert(near(s.hi[0] - s.x, -(s.ho[0] - s.x), 0.1) && near(s.hi[1] - s.y, -(s.ho[1] - s.y), 0.1), 'the other handle mirrors it');
    h.assert(near(pts[3].y, pts[2].y, 0.1), 'Shift: the clicked point snapped to the horizontal of the last one (y ' + pts[3].y + ' vs ' + pts[2].y + ')');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'pen: double-click finishes an open path; Esc finishes, a second Esc leaves; Undo point and Ctrl+Z take points back': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const n0 = (await h.doc(page)).layers.length;
    await startPen(page);
    const undoBtn = page.locator('.sxv-bar [data-act="undo"]');
    h.assert.equal(await undoBtn.getAttribute('aria-disabled'), 'true', 'Undo point is unavailable before the first point');
    await click(page, 200, 300); await click(page, 500, 300);
    h.assert.equal(await undoBtn.getAttribute('aria-disabled'), 'false', 'Undo point is available once a point is placed');
    const p = await at(page, 700, 500);
    await page.mouse.dblclick(p.x, p.y);
    await page.waitForTimeout(80);
    let d = await h.doc(page), l = d.layers[d.layers.length - 1];
    h.assert.equal(d.layers.length, n0 + 1, 'the double-click finished the path with one layer');
    h.assert(l.shape === 'vector' && !/Z/.test(l.params.d), 'an open path');
    h.assert.equal((await outline(page, l.id))[0].pts.length, 3, 'the double-click placed its point once and finished');
    h.assert.equal((await state(page)).points, 0, 'nothing left in the pen');
    h.assert.equal((await state(page)).mode, 'pen', 'the pen stays up');
    /* Esc finishes, a second Esc puts the pen down */
    await click(page, 200, 800); await click(page, 500, 850);
    await page.keyboard.press('Escape');
    d = await h.doc(page);
    h.assert.equal(d.layers.length, n0 + 2, 'Esc finished the second path');
    h.assert.equal((await state(page)).mode, 'pen', 'still in the pen after the first Esc');
    await page.keyboard.press('Escape');
    h.assert.equal((await state(page)).mode, null, 'the second Esc leaves');
    /* the Undo point button and Ctrl+Z while drawing */
    await startPen(page);
    const u0 = await undoLen(page);
    await click(page, 200, 300); await click(page, 500, 300); await click(page, 500, 600);
    await undoBtn.click();
    h.assert.equal((await state(page)).points, 2, 'Undo point removed one point');
    await h.key(page, 'z', { ctrl: true });
    h.assert.equal((await state(page)).points, 1, 'Ctrl+Z removed a point while drawing');
    h.assert.equal(await undoLen(page), u0, 'the document history was not touched');
    h.assert.equal((await h.doc(page)).layers.length, n0 + 2, 'no layer was removed by Ctrl+Z');
    await page.keyboard.press('Escape');
    h.assert.equal((await h.doc(page)).layers.length, n0 + 2, 'one point alone adds nothing');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: a handle on a smooth point mirrors the opposite one (same length), Alt breaks the pair': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [{ type: 'shape', shape: 'ellipse', x: 250, y: 300, w: 500, h: 360, fill: { type: 'solid', color: '#3F67D9' } }]);
    await editPoints(page, id);
    await click(page, 500, 300);   /* the top anchor: smooth, handles run sideways */
    const topIdx = async () => (await outline(page, id))[0].pts.findIndex((a) => near(a.x, 500, 1) && near(a.y, 300, 1));
    const get = async () => (await outline(page, id))[0].pts[await topIdx()];
    let t = await get();
    h.assert(t.hi && t.ho, 'the top point has both handles');
    h.assert.equal((await page.locator('.sxv-k').count()), 2, 'two handles are shown for the selected point');
    const lenHi0 = Math.hypot(t.hi[0] - t.x, t.hi[1] - t.y);
    h.assert(lenHi0 > 20, 'a real handle');
    /* drag the leaving handle straight down by 50 */
    const to = [t.ho[0], t.ho[1] + 50];
    await h.drag(page, await at(page, t.ho[0], t.ho[1]), await at(page, to[0], to[1]));
    t = await get();
    h.assert(near(t.ho[0], to[0], 2.5) && near(t.ho[1], to[1], 2.5), 'the handle is where it was dropped');
    const lenHi1 = Math.hypot(t.hi[0] - t.x, t.hi[1] - t.y);
    h.assert(near(lenHi1, lenHi0, 0.1), 'the opposite handle keeps its length (' + lenHi0 + ' vs ' + lenHi1 + ')');
    const cross = (t.ho[0] - t.x) * (t.hi[1] - t.y) - (t.ho[1] - t.y) * (t.hi[0] - t.x);
    const dot = (t.ho[0] - t.x) * (t.hi[0] - t.x) + (t.ho[1] - t.y) * (t.hi[1] - t.y);
    const lu = Math.hypot(t.ho[0] - t.x, t.ho[1] - t.y), lv = Math.hypot(t.hi[0] - t.x, t.hi[1] - t.y);
    h.assert(Math.abs(cross) / (lu * lv) < 0.01 && dot < 0, 'the opposite handle points the other way');
    /* Alt breaks the pair */
    const hiBefore = t.hi.slice();
    const from = await at(page, t.ho[0], t.ho[1]), dest = await at(page, t.ho[0] + 60, t.ho[1] - 80);
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    await page.keyboard.down('Alt');
    await page.mouse.move(dest.x, dest.y, { steps: 6 });
    await page.mouse.up(); await page.keyboard.up('Alt');
    await page.waitForTimeout(60);
    t = await get();
    h.assert(near(t.hi[0], hiBefore[0], 0.06) && near(t.hi[1], hiBefore[1], 0.06), 'Alt: the opposite handle did not move');
    h.assert(near(t.ho[1], to[1] - 80, 2.5), 'Alt: the dragged handle did move');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: a double-click on a point switches corner and smooth; Shift-click selects several; arrows nudge as one undo step': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [POLY]);
    await editPoints(page, id);
    let u = await undoLen(page);
    const pa = await at(page, 600, 300);
    await page.mouse.dblclick(pa.x, pa.y); await page.waitForTimeout(80);
    let pts = (await outline(page, id))[0].pts;
    h.assert(pts[1].hi && pts[1].ho, 'the double-click made the corner smooth');
    h.assert.equal(await undoLen(page), u + 1, 'one undo step');
    await page.mouse.dblclick(pa.x, pa.y); await page.waitForTimeout(80);
    pts = (await outline(page, id))[0].pts;
    h.assert(!pts[1].hi && !pts[1].ho, 'a second double-click makes it a corner again');
    h.assert.equal(await undoLen(page), u + 2, 'another undo step');
    /* Shift-click */
    await click(page, 200, 300);
    await page.keyboard.down('Shift'); await click(page, 600, 600); await page.keyboard.up('Shift');
    let st = await state(page);
    h.assert.equal(st.selected.length, 2, 'Shift-click adds to the selection: ' + JSON.stringify(st.selected));
    u = await undoLen(page);
    for (let i = 0; i < 3; i++) await h.key(page, 'ArrowRight');
    await h.key(page, 'ArrowDown', { shift: true });
    pts = (await outline(page, id))[0].pts;
    const mv = (a, x, y) => near(a.x, x, 0.06) && near(a.y, y, 0.06);
    h.assert(mv(pts[0], 203, 310) && mv(pts[2], 603, 610), 'the selected points moved by 3 and 10: ' + JSON.stringify([pts[0], pts[2]].map((a) => [a.x, a.y])));
    h.assert(mv(pts[1], 600, 300) && mv(pts[3], 200, 600), 'the others did not move');
    await page.waitForTimeout(750);
    h.assert.equal(await undoLen(page), u + 1, 'a run of presses is one undo step');
    await h.key(page, 'ArrowLeft');
    await page.waitForTimeout(750);
    h.assert.equal(await undoLen(page), u + 2, 'a press after a pause is a new step');
    await h.key(page, 'z', { ctrl: true });
    pts = (await outline(page, id))[0].pts;
    h.assert(mv(pts[0], 203, 310), 'undo takes back only the last step');
    await h.key(page, 'z', { ctrl: true });
    pts = (await outline(page, id))[0].pts;
    h.assert(mv(pts[0], 200, 300) && mv(pts[2], 600, 600), 'the next undo takes back the whole run');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: Open path and Close path; deleting down to one point removes the layer in one undo step': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [POLY]);
    await editPoints(page, id);
    const btn = page.locator('.sxv-bar [data-act="path"]');
    h.assert.equal((await btn.textContent()).trim(), 'Open path', 'a closed path offers Open path');
    await click(page, 600, 300);
    let u = await undoLen(page);
    await btn.click();
    let paths = await outline(page, id);
    h.assert(!paths[0].closed, 'the path is open');
    h.assert.equal(paths[0].pts.length, 4, 'no point was lost');
    h.assert.equal((await btn.textContent()).trim(), 'Close path', 'an open path offers Close path');
    h.assert.equal(await undoLen(page), u + 1, 'Open path is one undo step');
    await btn.click();
    paths = await outline(page, id);
    h.assert(paths[0].closed, 'the path is closed again');
    h.assert.equal((await btn.textContent()).trim(), 'Open path', 'back to Open path');
    h.assert.equal(await undoLen(page), u + 2, 'Close path is one undo step');
    /* delete down to one point */
    await click(page, 200, 600);
    await page.keyboard.press('Delete');
    h.assert.equal((await state(page)).points, 3, 'one point deleted');
    for (let i = 0; i < 1; i++) {
      await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
    }
    h.assert.equal((await state(page)).selected.length, 3, 'Ctrl+A selects every point');
    await click(page, 200, 300);   /* back to one selected point */
    await page.keyboard.press('Delete');
    h.assert.equal((await state(page)).points, 2, 'two points left, an open line');
    await click(page, 600, 300);
    u = await undoLen(page);
    await page.keyboard.press('Delete');
    await page.waitForTimeout(100);
    h.assert(!(await h.doc(page)).layers.some((x) => x.id === id), 'the last-but-one delete removed the layer');
    h.assert.equal(await undoLen(page), u + 1, 'removing the layer is one undo step');
    h.assert.equal((await state(page)).mode, null, 'editing ended');
    await h.key(page, 'z', { ctrl: true });
    h.assert((await h.doc(page)).layers.some((x) => x.id === id), 'one undo brings the layer back');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: a flipped layer and a non-uniformly resized one edit where the pointer is; untouched points stay': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const ids = await h.addLayers(page, [
      Object.assign({}, POLY, { flipX: true, x: 100, y: 100 }),
      Object.assign({}, POLY, { flipY: true, x: 100, y: 500, w: 300, h: 200 }),
      Object.assign({}, POLY, { x: 100, y: 300, w: 800, h: 150 })   /* the outline is 400 by 300: scaled 2 by 0.5 */
    ]);
    const labels = ['flipped across', 'flipped down', 'resized unevenly'];
    for (let i = 0; i < ids.length; i++) {
      await page.evaluate(() => window.LEStudioPen && window.LEStudioPen.stop());
      await editPoints(page, ids[i]);
      const before = (await outline(page, ids[i]))[0].pts, far = before[2];
      const others = before.filter((a) => a !== far);
      /* the page is 1080 wide at least: keep the drop on it */
      const to = { x: far.x - 40, y: far.y - 30 };
      await h.drag(page, await at(page, far.x, far.y), await at(page, to.x, to.y));
      const after = await outline(page, ids[i]);
      h.assert(others.every((a) => hasPoint(after, a.x, a.y, 0.08)), labels[i] + ': the untouched points did not move');
      h.assert(hasPoint(after, to.x, to.y, 2.5), labels[i] + ': the dragged point is under the pointer');
    }
    h.assert.noErrors(page);
    await page.context().close();
  },

  'toVector: one shape and several shapes become vectors in one undo step, boxes kept': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const ids = await h.addLayers(page, [RECT, { type: 'shape', shape: 'ellipse', name: 'Oval', x: 100, y: 700, w: 300, h: 200, fill: { type: 'solid', color: '#D94F3F' } }]);
    const box = (l) => [l.x, l.y, l.w, l.h].join(',');
    const before = (await h.doc(page)).layers.filter((l) => ids.indexOf(l.id) >= 0).map((l) => box(l));
    const wait = (list) => page.waitForFunction((a) => a.every((i) => window.LEStudio.scene.layer(i).shape === 'vector'), list, { timeout: 15000 });
    /* one */
    await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.cmd('toVector'); }, ids[0]);
    await wait([ids[0]]);
    let u0 = await undoLen(page);
    let d = await h.doc(page);
    h.assert(d.layers.find((l) => l.id === ids[0]).shape === 'vector' && d.layers.find((l) => l.id === ids[1]).shape === 'ellipse', 'only the selected shape changed');
    h.assert.equal(box(d.layers.find((l) => l.id === ids[0])), before[0], 'its box is kept');
    await h.key(page, 'z', { ctrl: true });
    h.assert.equal((await h.doc(page)).layers.find((l) => l.id === ids[0]).shape, 'rect', 'one undo takes the single conversion back');
    h.assert.equal(await undoLen(page), u0 - 1, 'it was one step');
    /* several */
    u0 = await undoLen(page);
    await page.evaluate((list) => { window.LEStudio.scene.select(list); window.LEStudio.cmd('toVector'); }, ids);
    await wait(ids);
    d = await h.doc(page);
    h.assert.equal(await undoLen(page), u0 + 1, 'two shapes converted in one undo step');
    ids.forEach((i, k) => h.assert.equal(box(d.layers.find((l) => l.id === i)), before[k], 'box kept for layer ' + k));
    h.assert.equal(d.layers.find((l) => l.id === ids[0]).fill.color, '#3F67D9', 'the fill is kept');
    await h.key(page, 'z', { ctrl: true });
    d = await h.doc(page);
    h.assert(d.layers.find((l) => l.id === ids[0]).shape === 'rect' && d.layers.find((l) => l.id === ids[1]).shape === 'ellipse', 'one undo takes both back');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: double-click on a vector shape enters editing; a click away from the box leaves': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [POLY]);
    await page.evaluate(() => window.LEStudio.scene.select([]));
    const p = await at(page, 400, 450);
    await page.mouse.dblclick(p.x, p.y);
    await page.waitForFunction(() => window.LEStudioPen && window.LEStudioPen.state().mode === 'pts', null, { timeout: 15000 });
    h.assert.equal((await state(page)).id, id, 'editing the double-clicked shape');
    await click(page, 900, 900);
    h.assert.equal((await state(page)).mode, null, 'a click outside the box leaves editing');
    const u = await undoLen(page);
    h.assert.equal((await h.doc(page)).layers.find((l) => l.id === id).shape, 'vector', 'still a vector shape');
    h.assert(u >= 1, 'history intact');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: the toolbar button is on vector and convertible shapes and shows pressed while editing': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [vid, rid] = await h.addLayers(page, [POLY, Object.assign({}, RECT, { x: 600, y: 700, w: 200, h: 200 })]);
    const btn = page.locator('#sx-tool [data-cmd="editPoints"]');
    await h.select(page, [vid]);
    await page.waitForTimeout(250);
    h.assert.equal(await btn.count(), 1, 'a vector shape has the Edit points button');
    h.assert.equal(await btn.getAttribute('aria-pressed'), 'false', 'not pressed before editing');
    await h.select(page, [rid]);
    await page.waitForTimeout(250);
    h.assert.equal(await btn.count(), 1, 'a library shape has it too');
    await btn.click();
    await page.waitForFunction(() => window.LEStudioPen && window.LEStudioPen.state().mode === 'pts', null, { timeout: 15000 });
    await page.waitForTimeout(250);
    h.assert.equal(await btn.getAttribute('aria-pressed'), 'true', 'pressed while editing');
    await btn.click();
    await page.waitForFunction(() => window.LEStudioPen.state().mode === null);
    await page.waitForTimeout(200);
    h.assert.equal(await btn.getAttribute('aria-pressed'), 'false', 'not pressed after leaving');
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await page.waitForTimeout(200);
    h.assert.equal(await btn.count(), 0, 'nothing selected, no button');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'phone: a touch drag moves an anchor and the other points stay': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h, 'small');
    const [id] = await h.addLayers(page, [POLY]);
    await editPoints(page, id);
    const before = (await outline(page, id))[0].pts, far = before[2], others = before.filter((a) => a !== far);
    const to = { x: far.x + 90, y: far.y + 60 };
    await h.touchDrag(page, await at(page, far.x, far.y), await at(page, to.x, to.y));
    const after = await outline(page, id);
    h.assert(others.every((a) => hasPoint(after, a.x, a.y, 0.06)), 'the other points did not move');
    h.assert(hasPoint(after, to.x, to.y, 2.5), 'the point followed the finger');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'edit points: keyboard. Tab walks the points, focus stays after an edit, the live region speaks': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const [id] = await h.addLayers(page, [POLY]);
    await editPoints(page, id);
    const focusKey = () => page.evaluate(() => { const a = document.activeElement; return a && a.getAttribute ? a.getAttribute('data-k') : null; });
    const live = () => page.locator('.sxv-live').textContent();
    await click(page, 200, 300);
    h.assert.equal(await focusKey(), '0:0', 'a clicked point has focus');
    const t0 = await live();
    await page.keyboard.press('Tab'); await page.waitForTimeout(120);
    h.assert.equal(await focusKey(), '0:1', 'Tab moves to the next point');
    h.assert.equal(JSON.stringify((await state(page)).selected), '["0:1"]', 'the focused point is the selected one');
    const t1 = await live();
    h.assert(/Point 2 of 4/.test(t1) && t1 !== t0, 'the live region names the point: ' + t1);
    h.assert.equal(await page.locator('.sxv-a[data-k="0:1"]').getAttribute('aria-pressed'), 'true', 'aria-pressed follows');
    await page.keyboard.press('Tab'); await page.waitForTimeout(80);
    h.assert.equal(await focusKey(), '0:2', 'Tab again');
    await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(80);
    h.assert.equal(await focusKey(), '0:1', 'Shift+Tab goes back');
    /* an edit by key keeps focus on the point */
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(120);
    h.assert.equal(await focusKey(), '0:1', 'focus is kept after nudging');
    const pts = (await outline(page, id))[0].pts;
    h.assert(near(pts[1].x, 602, 0.06) && near(pts[1].y, 300, 0.06), 'the focused point moved by two');
    await page.locator('.sxv-bar [data-act="smooth"]').click();
    await page.waitForTimeout(150);
    h.assert(/smooth/i.test(await live()), 'the live region reports the change: ' + await live());
    h.assert.noErrors(page);
    await page.context().close();
  },

  'dark theme: the pen and Edit points bars are readable': async ({ browser, base, h }) => {
    const page = await h.openTheme(browser, base, '/studio/', 'desktop', 'dark');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.useSample());
    await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
    await h.settle(page);
    await startPen(page);
    await click(page, 300, 300); await click(page, 700, 300); await click(page, 500, 600);
    h.assert(await page.locator('.sxv-bar').isVisible(), 'the pen bar is visible');
    let ink = await h.inkContrast(page, '.sxv-bar .sxv-btn');
    h.assert(ink.length >= 3 && ink.every((i) => i.ratio >= 4.5), 'pen bar text meets 4.5:1 in dark: ' + JSON.stringify(ink.map((i) => [i.text, i.ratio])));
    await page.locator('.sxv-bar [data-act="close"]').click();
    const d = await h.doc(page), l = d.layers[d.layers.length - 1];
    await page.locator('.sxv-bar [data-act="done"]').click();
    await editPoints(page, l.id);
    h.assert(await page.locator('.sxv-bar').isVisible() && (await page.locator('.sxv-a').count()) === 3, 'the Edit points bar and three points are shown');
    ink = await h.inkContrast(page, '.sxv-bar .sxv-btn');
    h.assert(ink.every((i) => i.ratio >= 4.5), 'Edit points bar text meets 4.5:1 in dark: ' + JSON.stringify(ink.map((i) => [i.text, i.ratio])));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'draw panel: the pen row starts the pen': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await h.openPanel(page, 'draw');
    const row = page.locator('.sxd-penrow');
    h.assert.equal(await row.count(), 1, 'the Draw panel has the pen row');
    await row.click();
    await page.waitForFunction(() => window.LEStudioPen && window.LEStudioPen.state().mode === 'pen', null, { timeout: 15000 });
    await page.waitForTimeout(200);
    h.assert.equal(await row.getAttribute('aria-pressed'), 'true', 'the row shows the pen is on');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.LEStudioPen.state().mode === null);
    h.assert.noErrors(page);
    await page.context().close();
  }
};
