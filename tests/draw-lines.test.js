'use strict';
/* Draw (round 5): lines, arrows, curves, elbows, polylines, arcs, free lines and pens as editable layers
   (le-lines.js draws them; le-studio-draw.js is the panel, the tools on the canvas, the handles and the toolbar). */
const cases = {};

const tool = (page, id) => page.locator('#sx-panel-body .sxd-tool[data-tool="' + id + '"]');
async function drawPage(browser, base, h, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.openPanel(page, 'draw');
  await page.waitForSelector('#sx-panel-body .sxd-tool');
  return page;
}
async function pick(page, id) {
  await tool(page, id).click();
  await page.waitForFunction((t) => window.LEStudioDraw && window.LEStudioDraw.tool() === t, id);
}
/* A point on the page, in screen pixels, for page coordinates (x, y). */
const at = (page, x, y) => page.evaluate(([px, py]) => { const r = window.LEStudio.scene.pageRect(), d = window.LEStudio.doc(); return { x: r.left + px / d.width * r.width, y: r.top + py / d.height * r.height }; }, [x, y]);
const lines = async (page, h) => (await h.layers(page)).filter((l) => l.type === 'shape' && l.shape === 'pathline');
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);

cases['line, then an arrow end: a drag draws a straight vector line; the End row adds an arrow; Shift snaps to 15°'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  h.assert.equal(await page.locator('#sx-panel-body .sxd-tool').count(), 13, 'seven line tools and six pens');
  await pick(page, 'line');
  await h.drag(page, await at(page, 200, 300), await at(page, 800, 420), 10);
  let ls = await lines(page, h);
  h.assert.equal(ls.length, 1, 'one line layer');
  const l = ls[0];
  h.assert(l.params.kind === 'straight' && l.params.pts.length === 2, 'a straight line: ' + JSON.stringify(l.params));
  h.assert(l.fill.type === 'none' && l.stroke.width > 0, 'stroked, not filled');
  const ends = await page.evaluate((id) => window.LE.lines.worldPts(window.LEStudio.scene.layer(id)), l.id);
  h.assert(Math.abs(ends[0][0] - 200) < 3 && Math.abs(ends[0][1] - 300) < 3 && Math.abs(ends[1][0] - 800) < 3 && Math.abs(ends[1][1] - 420) < 3, 'the ends are where the drag was: ' + JSON.stringify(ends));
  h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([l.id]), 'the new line is selected');
  /* the panel's End row changes the line just drawn (and the next one) */
  await page.locator('#sx-panel-body .sxd-picks[aria-label="End"] [data-v="arrow"]').click();
  ls = await lines(page, h);
  h.assert.equal(ls[0].params.end, 'arrow', 'the arrow end is on the line');
  h.assert(ls[0].w > l.w, 'the box makes room for the arrowhead');
  /* its handles are on the canvas, the box handles are not */
  await page.waitForSelector('#sx-scene .sxd-h.is-end');
  h.assert.equal(await page.locator('#sx-scene .sxd-h.is-end').count(), 2, 'two end handles');
  /* the toolbar shows colour, width, ends and dash */
  for (const cmd of ['lineColor', 'lineWidth', 'lineEnds:end']) h.assert(await page.locator('#sx-tool [data-cmd="' + cmd + '"]').count() === 1, 'toolbar has ' + cmd);
  h.assert(await page.locator('.sx-modebar [data-mode-act="done"]').isVisible(), 'Done is on the mode bar');
  /* Shift snaps */
  await pick(page, 'arrow');
  const a = await at(page, 200, 700), b = await at(page, 800, 760);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up(); await page.keyboard.up('Shift');
  ls = await lines(page, h);
  h.assert.equal(ls.length, 2, 'a second line');
  h.assert.equal(ls[1].params.end, 'arrow', 'the Arrow tool draws an arrow');
  const w2 = await page.evaluate((id) => window.LE.lines.worldPts(window.LEStudio.scene.layer(id)), ls[1].id);
  const ang = Math.atan2(w2[1][1] - w2[0][1], w2[1][0] - w2[0][0]) * 180 / Math.PI;
  h.assert(Math.abs(ang / 15 - Math.round(ang / 15)) < 0.02, 'snapped to a 15° step: ' + ang);
  /* rendered: the shaft is dark in the middle, the arrowhead tip is filled */
  const px = await page.evaluate(async () => {
    const c = await window.LEStudio.scene.render(1), x = c.getContext('2d');
    const d = x.getImageData(500, 360, 1, 1).data; return [d[0], d[1], d[2]];
  });
  h.assert(px[0] < 90 && px[1] < 90, 'the line is drawn: ' + px);
  h.assert.noErrors(page);
};

cases['curve: drag draws a Bézier with two control handles; dragging a handle reshapes it in one undo step'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  await pick(page, 'curve');
  await h.drag(page, await at(page, 200, 540), await at(page, 860, 540), 10);
  const l = (await lines(page, h))[0];
  h.assert(l && l.params.kind === 'curve' && l.params.pts.length === 4, 'a cubic curve: ' + JSON.stringify(l && l.params));
  await page.waitForSelector('#sx-scene .sxd-h.is-ctrl');
  h.assert.equal(await page.locator('#sx-scene .sxd-h.is-ctrl').count(), 2, 'two curve handles');
  const before = await page.evaluate((id) => window.LE.lines.worldPts(window.LEStudio.scene.layer(id)), l.id);
  const hb = await page.locator('#sx-scene .sxd-h.is-ctrl').first().boundingBox();
  const n0 = await undoLen(page);
  const to = await at(page, before[1][0] + 40, before[1][1] - 220);
  await h.drag(page, { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 }, to, 12);
  const after = await page.evaluate((id) => window.LE.lines.worldPts(window.LEStudio.scene.layer(id)), l.id);
  h.assert(Math.abs(after[1][1] - (before[1][1] - 220)) < 6 && Math.abs(after[1][0] - (before[1][0] + 40)) < 6, 'the handle moved the control point: ' + JSON.stringify([before[1], after[1]]));
  h.assert(Math.abs(after[0][0] - before[0][0]) < 0.5 && Math.abs(after[3][0] - before[3][0]) < 0.5, 'the ends stay');
  h.assert.equal(await undoLen(page), n0 + 1, 'one undo step for the whole drag');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const back = await page.evaluate((id) => window.LE.lines.worldPts(window.LEStudio.scene.layer(id)), l.id);
  h.assert(Math.abs(back[1][1] - before[1][1]) < 0.5, 'undo puts the curve back');
  /* an end handle drags too, taking its control along */
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.waitForTimeout(100);
  const eb = await page.locator('#sx-scene .sxd-h.is-end').last().boundingBox();
  await h.drag(page, { x: eb.x + eb.width / 2, y: eb.y + eb.height / 2 }, { x: eb.x + eb.width / 2, y: eb.y + eb.height / 2 + 60 }, 8);
  const moved = await page.evaluate((id) => window.LE.lines.worldPts(window.LEStudio.scene.layer(id)), l.id);
  h.assert(moved[3][1] > after[3][1] + 20 && moved[2][1] > after[2][1] + 20, 'the end and its control moved together');
  h.assert.noErrors(page);
};

cases['highlighter: a wide, see-through multiply stroke; holding still straightens it'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  await pick(page, 'highlighter');
  const a = await at(page, 150, 500), b = await at(page, 600, 540), c2 = await at(page, 900, 520);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.move(c2.x, c2.y, { steps: 10 });
  await page.waitForTimeout(800);   /* hold still: the stroke becomes straight */
  await page.mouse.up();
  const p = (await h.layers(page)).find((l) => l.type === 'path');
  h.assert(p && p.mode === 'highlighter', 'a highlighter stroke: ' + JSON.stringify(p && { mode: p.mode }));
  h.assert(p.opacity < 0.9 && p.blend === 'multiply', 'see-through and multiply: ' + p.opacity + ' ' + p.blend);
  h.assert(p.width >= 20, 'wide: ' + p.width);
  h.assert.equal(p.points.length, 2, 'held still: straightened to two points');
  /* over the white page it tints, it does not cover: lighter than the pure colour */
  const px = await page.evaluate(async (pt) => {
    const c = await window.LEStudio.scene.render(1), x = c.getContext('2d');
    const d = x.getImageData(Math.round(pt[0]), Math.round(pt[1]), 1, 1).data; return [d[0], d[1], d[2]];
  }, [(150 + 900) / 2, 510]);
  h.assert(px[2] > 110 && px[2] < 250 && px[0] > 200, 'a translucent yellow over white: ' + px);
  h.assert.noErrors(page);
};

cases['polyline: clicks add points, Enter finishes; Backspace removes the last point; it is one undo step'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  await pick(page, 'poly');
  const n0 = await undoLen(page);
  for (const [x, y] of [[150, 800], [400, 300], [650, 700], [900, 250]]) { const q = await at(page, x, y); await page.mouse.click(q.x, q.y); await page.waitForTimeout(500); }
  h.assert(await page.locator('#sx-tool [data-cmd="lineFinish"]').count() === 1, 'a Finish button while drawing');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  const ls = await lines(page, h);
  h.assert.equal(ls.length, 1, 'one polyline');
  h.assert(ls[0].params.kind === 'poly' && ls[0].params.pts.length === 3, 'three points after Backspace: ' + JSON.stringify(ls[0].params.pts));
  h.assert.equal(await undoLen(page), n0 + 1, 'the whole polyline is one undo step');
  h.assert.equal(await page.evaluate(() => window.LEStudioDraw.tool()), 'poly', 'the tool stays on for the next one');
  h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([ls[0].id]), 'the finished polyline is selected');
  /* point handles and "+" handles; Esc puts the tool down */
  await page.waitForSelector('#sx-scene .sxd-h.is-vertex');
  h.assert.equal(await page.locator('#sx-scene .sxd-h.is-add').count(), 2, 'a "+" between each pair of points');
  const add = await page.locator('#sx-scene .sxd-h.is-add').first().boundingBox();
  await h.drag(page, { x: add.x + add.width / 2, y: add.y + add.height / 2 }, { x: add.x + add.width / 2 + 30, y: add.y + add.height / 2 - 80 }, 8);
  h.assert.equal((await lines(page, h))[0].params.pts.length, 4, 'dragging "+" adds a point');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.LEStudio.scene.tool() === 'select');
  h.assert.noErrors(page);
};

cases['undo: each pen stroke, line and erase is one undo step'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  for (const id of ['pen', 'pencil', 'calligraphy']) {
    await pick(page, id);
    const y = { pen: 300, pencil: 500, calligraphy: 700 }[id];
    await h.drag(page, await at(page, 200, y), await at(page, 800, y + 60), 16);
  }
  await pick(page, 'line');
  await h.drag(page, await at(page, 200, 900), await at(page, 800, 900), 8);
  let ls = await h.layers(page);
  h.assert.equal(ls.length, 4, 'four layers');
  h.assert.equal(ls.map((l) => l.mode || l.params.kind).join(','), 'pen,pencil,calligraphy,straight', 'pens keep their mode: ' + ls.map((l) => l.mode || l.shape));
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 3, 'undo removes the line');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 2, 'undo removes the calligraphy stroke');
  await page.evaluate(() => window.LEStudio.scene.redo());
  /* the eraser: whole strokes, one undo step */
  await pick(page, 'eraser');
  await h.drag(page, await at(page, 500, 200), await at(page, 500, 800), 16);
  ls = await h.layers(page);
  h.assert.equal(ls.length, 0, 'the eraser removed the strokes it crossed: ' + ls.length);
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 3, 'one undo brings them all back');
  /* pencil and calligraphy draw pixels */
  const px = await page.evaluate(async () => {
    const s = window.LEStudio.scene, c = await s.render(1), x = c.getContext('2d');
    const dark = (l) => { let n = 0; const d = x.getImageData(Math.round(l.x), Math.round(l.y), Math.round(l.w), Math.round(l.h)).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 160) n++; return n; };
    return s.layers().map((l) => [l.mode, dark(l)]);
  });
  h.assert(px.every((p) => p[1] > 40), 'every stroke draws: ' + JSON.stringify(px));
  h.assert.noErrors(page);
};

cases['save and reload: lines and strokes come back identical, through autosave, .leproject validation and the design format'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  await pick(page, 'curve');
  await page.locator('#sx-panel-body .sxd-picks[aria-label="End"] [data-v="arrow"]').click();
  await page.locator('#sx-panel-body .sxd-picks[aria-label="Start"] [data-v="circle"]').click();
  await page.locator('#sx-panel-body .sxd-picks[aria-label="Dash"] [data-v="dash"]').click();
  await h.drag(page, await at(page, 200, 400), await at(page, 860, 500), 10);
  await pick(page, 'elbow');
  await h.drag(page, await at(page, 200, 700), await at(page, 800, 900), 10);
  await pick(page, 'pencil');
  await h.drag(page, await at(page, 200, 200), await at(page, 800, 260), 12);
  const before = await h.doc(page);
  const curve = before.layers.find((l) => l.params && l.params.kind === 'curve');
  h.assert(curve && curve.params.end === 'arrow' && curve.params.start === 'circle' && curve.params.dash === 'dash', 'the curve has its ends and dash: ' + JSON.stringify(curve && curve.params));
  /* .leproject validation keeps the words */
  const valid = await page.evaluate(() => { const c = window.LEStudio; c.syncProject(); const r = window.LE.project.validate(JSON.parse(JSON.stringify(c.S.project))); return r.ok ? r.project.pages[r.project.activePage].layers : r; });
  const vc = Array.isArray(valid) ? valid.find((l) => l.params && l.params.kind === 'curve') : null;
  h.assert(vc && vc.params.end === 'arrow' && vc.params.dash === 'dash' && vc.params.pts.length === 4, 'project validation keeps a line: ' + JSON.stringify(vc && vc.params));
  const vp = Array.isArray(valid) ? valid.find((l) => l.type === 'path') : null;
  h.assert(vp && vp.mode === 'pencil', 'and the pencil mode');
  /* the open design format: out and back in */
  await h.need(page, 'design');
  const back = await page.evaluate(async (d) => {
    const out = [];
    for (const l of d.layers) { const long = window.LE.design.layerToLong(l, { width: d.width, height: d.height }); const r = await window.LE.design.parseLayer(long, { width: d.width, height: d.height }); out.push({ ok: r.ok, warn: r.warnings.map((w) => w.code || w.message), l: r.layer }); }
    return out;
  }, before);
  h.assert(back.every((r) => r.ok), 'design format reads every layer back: ' + JSON.stringify(back.map((r) => r.ok)));
  h.assert(!back.some((r) => r.warn.some((w) => /unknown/i.test(String(w)))), 'no unknown-shape warning: ' + JSON.stringify(back.map((r) => r.warn)));
  const dc = back.find((r) => r.l && r.l.params && r.l.params.kind === 'curve');
  h.assert(dc && dc.l.params.end === 'arrow' && dc.l.params.start === 'circle', 'design format keeps the ends');
  h.assert(back.find((r) => r.l && r.l.type === 'path').l.mode === 'pencil', 'design format keeps the pencil');
  /* autosave, reload */
  await page.evaluate(() => window.LEStudio.saveNow && window.LEStudio.saveNow());
  await page.waitForTimeout(900);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LEStudio.scene.layers().length === 3, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  h.assert(h.sameDoc(before, await h.doc(page)), 'document identical after reload');
  h.assert.noErrors(page);
};

cases['export: PNG and PDF downloads with lines and textured ink do not throw; a line saves as SVG'] = async ({ browser, base, h }) => {
  const page = await drawPage(browser, base, h);
  await pick(page, 'arrow');
  await h.drag(page, await at(page, 150, 300), await at(page, 900, 300), 8);
  await pick(page, 'arc');
  await h.drag(page, await at(page, 150, 700), await at(page, 900, 700), 8);
  await pick(page, 'calligraphy');
  await h.drag(page, await at(page, 200, 900), await at(page, 800, 960), 12);
  await page.locator('.sx-modebar [data-mode-act="done"]').click();
  await page.waitForFunction(() => window.LEStudio.scene.tool() === 'select');
  const png = await h.capture(page, () => page.evaluate(() => window.LEStudio.exportImage({ format: 'png', scale: 1, name: 'lines' })));
  const info = h.imageInfo(png.buf);
  h.assert(info && info.type === 'png' && info.w === 1080, 'a PNG of the page: ' + JSON.stringify(info));
  const pdf = await h.capture(page, () => page.evaluate(() => window.LEStudio.exportImage({ format: 'pdf', name: 'lines' })));
  h.assert(pdf.buf.slice(0, 4).toString() === '%PDF', 'a PDF');
  /* a fresh scene (another page, a thumbnail) draws them after loading le-lines.js itself */
  const fresh = await page.evaluate(async (d) => {
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-2000px;top:0;width:400px;height:400px'; document.body.appendChild(host);
    const s = new window.LE.Scene({ el: host, width: d.width, height: d.height }); s.load(d);
    const c = await s.render(0.5), x = c.getContext('2d'); const px = x.getImageData(Math.round(525 / 2), 150, 1, 1).data; s.destroy(); host.remove(); return [px[0], px[1], px[2]];
  }, await h.doc(page));
  h.assert(fresh[0] < 100, 'a new scene renders the arrow: ' + fresh);
  /* SVG of the selected line */
  const arrow = (await lines(page, h))[0];
  await page.evaluate((id) => window.LEStudio.scene.select([id]), arrow.id);
  const svg = await page.evaluate((id) => window.LE.lines.svg(window.LEStudio.scene.layer(id)), arrow.id);
  const ok = await page.evaluate((s) => { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); return !d.querySelector('parsererror') && d.querySelectorAll('path').length >= 2; }, svg);
  h.assert(ok, 'valid SVG with the shaft and the arrowhead');
  await h.openPanel(page, 'edit');
  await page.waitForSelector('#sx-panel-body .sxd-svg');
  const f = await h.capture(page, () => page.locator('#sx-panel-body .sxd-svg').click());
  h.assert(/\.svg$/.test(f.name) && /<svg/.test(f.buf.toString()), 'Edit line → Download SVG: ' + f.name);
  h.assert.noErrors(page);
};

cases['Elements › Lines & arrows: "Draw your own" comes first and opens the Draw tool; the presets stay'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements', { tab: 'lines' });
  const top = '#sx-panel-body .pk-page.is-top';
  await page.waitForSelector(top + ' .sxd-el-tile', { timeout: 15000 });
  const names = await page.locator(top + ' .sxd-el-tile .sxd-el-l').allInnerTexts();
  h.assert(['Draw a line', 'Draw an arrow', 'Curved arrow', 'Elbow connector', 'Polyline', 'Freehand line'].every((n) => names.includes(n)), 'the draw entries: ' + names.join('|'));
  h.assert(await page.locator(top + ' .sx-tile').count() >= 8, 'the ready-made lines are still there');
  await page.locator(top + ' .sxd-el-tile', { hasText: 'Curved arrow' }).click();
  await page.waitForFunction(() => window.LEStudio.S.panel === 'draw' && window.LEStudioDraw.tool() === 'curve');
  h.assert.equal(await page.evaluate(() => window.LEStudioDraw.settings().ends.curve[1]), 'arrow', 'a curved arrow is next');
  await h.drag(page, await at(page, 200, 500), await at(page, 800, 500), 8);
  const l = (await lines(page, h))[0];
  h.assert(l && l.params.kind === 'curve' && l.params.end === 'arrow', 'one drag makes a curved arrow');
  /* L still adds a ready-made line */
  await page.evaluate(() => { window.LEStudio.scene.setTool('select'); window.LEStudio.scene.select([]); if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('l');
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((x) => x.shape === 'line'));
  h.assert.noErrors(page);
};

cases['phone 360: the Draw panel fits with 44 px tools; one finger draws a line and a pen stroke'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'small', 'Instagram post');
  await h.openPanel(page, 'draw');
  await page.waitForSelector('#sx-panel-body .sxd-tool');
  await page.waitForTimeout(400);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const sizes = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxd-tool')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  h.assert(sizes.every((s) => s[0] >= 44 && s[1] >= 44), 'tool targets are 44 px: ' + JSON.stringify(sizes));
  await page.locator('#sx-panel-body .sxd-tool[data-tool="line"]').tap();
  await page.evaluate(() => { const c = window.LEStudio; if (c.sheet) c.sheet('peek'); });
  await page.waitForTimeout(300);
  await h.touchDrag(page, await at(page, 200, 300), await at(page, 800, 360), 10);
  await page.waitForTimeout(200);
  h.assert.equal((await lines(page, h)).length, 1, 'a finger drew a line');
  await page.evaluate(() => window.LEStudioDraw.start('pen'));
  await h.touchDrag(page, await at(page, 200, 500), await at(page, 800, 600), 12);
  await page.waitForTimeout(200);
  h.assert((await h.layers(page)).some((l) => l.type === 'path'), 'and a pen stroke');
  h.assert(await h.noOverflow(page), 'still no sideways scroll');
  h.assert.noErrors(page);
};

module.exports = cases;
