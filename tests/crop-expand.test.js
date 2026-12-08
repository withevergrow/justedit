'use strict';
/* Crop can grow as well as shrink: in crop mode the handles move the crop window out to the whole photo and, past
   its edge, keep growing the frame (the photo enlarges to fill it). Template photo slots get the handles too. */

async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.need(page, ['templates']);
  return page;
}
/* Opens the A4 property flyer and pre-crops one photo slot to its middle 60 %, with the frame at the photo's aspect. */
async function flyer(page, id) {
  return page.evaluate(async (id) => {
    const c = window.LEStudio;
    await window.LE.templates.apply('a4-property-flyer', 'new');
    let l = c.scene.layers().find((x) => x.id === id);
    const t0 = Date.now();
    while (!c.scene._assetSize(l.src) && Date.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 100));
    const sz = c.scene._assetSize(l.src);
    const w = l.w * 0.8, hh = w * (0.6 * sz.h) / (0.6 * sz.w);
    c.patch(id, { crop: { x: 0.2, y: 0.2, w: 0.6, h: 0.6 }, w: w, h: hh });
    c.scene.select([id]);
    return { layer: JSON.parse(JSON.stringify(c.L(id))), size: sz };
  }, id);
}
const L = (page, id) => page.evaluate((id) => JSON.parse(JSON.stringify(window.LEStudio.L(id))), id);
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const tool = (page) => page.evaluate(() => window.LEStudio.scene.tool());

const cases = {};

cases['property flyer: dragging crop handles outward grows the crop window and the frame, Enter applies, one undo step'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const { layer: l0 } = await flyer(page, 'detail-1');
  h.assert(l0.slot, 'template photo is a slot');
  const n0 = await undoLen(page);
  await page.evaluate(() => window.LEStudio.startCrop('detail-1'));
  h.assert.equal(await tool(page), 'crop', 'crop mode');
  const se = await h.handleBox(page, 'se', '.le-crop');
  h.assert(se && se.w > 0, 'crop handles shown on a template photo slot');
  /* Outward on both axes: still inside the photo, so the window grows and shows more of it. */
  await h.drag(page, se, { x: se.x + 50, y: se.y + 30 });
  let l = await L(page, 'detail-1');
  h.assert(l.crop.w > l0.crop.w + 0.01 && l.crop.h > l0.crop.h + 0.01, 'crop window grew: ' + JSON.stringify(l.crop));
  h.assert(l.w > l0.w + 5 && l.h > l0.h + 5, 'frame grew: ' + l.w + ' x ' + l.h);
  h.assert(Math.abs(l.x - l0.x) < 0.5 && Math.abs(l.y - l0.y) < 0.5, 'opposite corner stayed');
  /* Free form: only the width changes on the east handle. */
  const mid = l;
  const e = await h.handleBox(page, 'e', '.le-crop');
  await h.drag(page, e, { x: e.x + 40, y: e.y + 25 });
  l = await L(page, 'detail-1');
  h.assert(l.w > mid.w + 5 && Math.abs(l.h - mid.h) < 0.5, 'east handle: width only (' + mid.w + ' -> ' + l.w + ', h ' + mid.h + ' -> ' + l.h + ')');
  /* Past the photo's left edge the frame keeps growing; the photo enlarges and the crop stays inside it. */
  const before = l;
  const w = await h.handleBox(page, 'w', '.le-crop');
  await h.drag(page, w, { x: w.x - 400, y: w.y });
  l = await L(page, 'detail-1');
  h.assert(l.w > before.w + 50, 'frame grew past the photo edge: ' + before.w + ' -> ' + l.w);
  h.assert(l.crop.x >= -1e-6 && l.crop.x < 1e-3, 'crop reaches the left edge: ' + l.crop.x);
  h.assert(l.crop.y >= -1e-6 && l.crop.y + l.crop.h <= 1 + 1e-6 && l.crop.x + l.crop.w <= 1 + 1e-6, 'crop inside the photo: ' + JSON.stringify(l.crop));
  const ratioShown = (l.crop.w * 1) / l.crop.h, ratioFrame = l.w / l.h;
  const sz = await page.evaluate((src) => window.LEStudio.scene._assetSize(src), l.src);
  h.assert(Math.abs((l.crop.w * sz.w) / (l.crop.h * sz.h) - ratioFrame) < 0.01, 'photo not stretched (' + ratioShown + ')');
  /* The whole photo is drawn (dimmed by the overlay) around the window while cropping. */
  const s = await page.evaluate(() => { const s = window.LEStudio.scene._crop; return s && { fw: s.fw, fh: s.fh }; });
  h.assert(s && s.fw >= l.w - 0.5 && s.fh >= l.h - 0.5 && Math.abs(s.fw * l.crop.w - l.w) < 0.5, 'ghost is the whole photo: ' + JSON.stringify([s, l.w, l.h, l.crop]));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  h.assert.equal(await tool(page), 'select', 'Enter applies');
  h.assert.equal(await undoLen(page), n0 + 1, 'crop is one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  l = await L(page, 'detail-1');
  h.assert(Math.abs(l.w - l0.w) < 1e-6 && JSON.stringify(l.crop) === JSON.stringify(l0.crop), 'undo restores the frame and crop');
  h.assert.noErrors(page, [/404/]);
};

cases['crop expand: Esc cancels, Shift keeps the shape, rotated photos grow along their own axes'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const { layer: l0 } = await flyer(page, 'detail-2');
  await page.evaluate(() => window.LEStudio.startCrop('detail-2'));
  let se = await h.handleBox(page, 'se', '.le-crop');
  await h.drag(page, se, { x: se.x + 60, y: se.y + 10 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  let l = await L(page, 'detail-2');
  h.assert(Math.abs(l.w - l0.w) < 1e-6 && JSON.stringify(l.crop) === JSON.stringify(l0.crop), 'Esc cancels');
  /* Shift on a corner keeps the frame's aspect. */
  await page.evaluate(() => window.LEStudio.startCrop('detail-2'));
  se = await h.handleBox(page, 'se', '.le-crop');
  await page.mouse.move(se.x, se.y);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(se.x + 60, se.y + 5, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  l = await L(page, 'detail-2');
  h.assert(l.w > l0.w + 5 && Math.abs(l.w / l.h - l0.w / l0.h) < 0.01, 'shift keeps the aspect: ' + (l.w / l.h) + ' vs ' + (l0.w / l0.h));
  /* Double-click inside applies. */
  await page.waitForTimeout(500);
  const mid = await page.evaluate(() => { const r = window.LEStudio.scene.screenRect('detail-2'); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.dblclick(mid.x, mid.y);
  await page.waitForTimeout(100);
  h.assert.equal(await tool(page), 'select', 'double-click applies');
  h.assert(Math.abs((await L(page, 'detail-2')).w - l.w) < 1e-6, 'applied crop kept');
  /* Rotated 90 degrees: the east handle (now at the bottom on screen) grows the photo's own width. */
  await page.evaluate(() => window.LEStudio.patch('detail-2', { rotation: 90 }));
  const r0 = await L(page, 'detail-2');
  await page.evaluate(() => window.LEStudio.startCrop('detail-2'));
  const e = await h.handleBox(page, 'e', '.le-crop');
  await h.drag(page, e, { x: e.x, y: e.y + 40 });
  l = await L(page, 'detail-2');
  h.assert(l.w > r0.w + 5 && Math.abs(l.h - r0.h) < 0.5 && l.crop.w > r0.crop.w, 'rotated: width grew along the photo axis (' + r0.w + ' -> ' + l.w + ')');
  await page.keyboard.press('Enter');
  h.assert.noErrors(page, [/404/]);
};

cases['crop expand on touch, zoomed in, with a round mask'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  const { layer: l0 } = await flyer(page, 'detail-1');
  await page.evaluate(() => { const c = window.LEStudio; c.patch('detail-1', { mask: 'ellipse', radius: 30 }); c.scene.zoomTo(c.scene.zoom() * 1.6); });
  await page.evaluate(() => window.LEStudio.startCrop('detail-1'));
  const id = 'detail-1';
  await page.evaluate((id) => { const r = window.LEStudio.scene.screenRect(id); window.scrollTo(0, 0); return r; }, id);
  const e = await h.handleBox(page, 'e', '.le-crop');
  h.assert(e, 'handle on phone');
  const vw = await page.evaluate(() => innerWidth);
  const to = { x: Math.min(vw - 4, e.x + 30), y: e.y };
  h.assert(to.x > e.x + 10, 'room to drag');
  await h.touchDrag(page, e, to);
  const l = await L(page, id);
  h.assert(l.w > l0.w + 2 && l.crop.w > l0.crop.w, 'touch drag grew the crop: ' + l0.w + ' -> ' + l.w);
  h.assert.equal(l.mask, 'ellipse', 'mask kept');
  h.assert.noErrors(page, [/404/]);
};

/* Base photo and plain photo layers: the page follows a crop of the base photo; a photo in a bigger design stays inside the page. */
const pageOf = (page) => page.evaluate(() => { const d = window.LEStudio.doc(); return { w: d.width, h: d.height }; });
const baseOf = (page) => page.evaluate(() => { const c = window.LEStudio; const l = JSON.parse(JSON.stringify(c.baseLayer())); return l; });
async function exportSize(page, h) {
  const f = await h.capture(page, () => page.evaluate(() => window.LEStudio.exportImage({ format: 'png', scale: 1 })));
  return h.imageInfo(f.buf);
}

cases['base photo: 1:1 then Done makes a square page the photo fills, export matches, one undo restores'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop');
  const p0 = await pageOf(page), b0 = await baseOf(page);
  const n0 = await undoLen(page);
  h.assert(p0.w !== p0.h, 'start from a non square photo: ' + JSON.stringify(p0));
  await page.evaluate((id) => { const c = window.LEStudio; c.scene.select([id]); c.startCrop(id); c.cropRatio(1); }, b0.id);
  await page.evaluate(() => window.LEStudio.scene.setTool('select'));
  const p1 = await pageOf(page), b1 = await baseOf(page);
  const side = Math.min(p0.w, p0.h);
  h.assert(Math.abs(p1.w - p1.h) <= 1 && Math.abs(p1.w - side) <= 1, 'page is square: ' + JSON.stringify(p1));
  h.assert(Math.abs(b1.x) < 0.5 && Math.abs(b1.y) < 0.5 && Math.abs(b1.w - p1.w) < 0.5 && Math.abs(b1.h - p1.h) < 0.5, 'photo fills the page, no overflow: ' + JSON.stringify([b1.x, b1.y, b1.w, b1.h]));
  const info = await exportSize(page, h);
  h.assert(info.w === p1.w && info.h === p1.h, 'PNG matches the crop: ' + JSON.stringify(info));
  h.assert.equal(await undoLen(page), n0 + 1, 'one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const p2 = await pageOf(page), b2 = await baseOf(page);
  h.assert(p2.w === p0.w && p2.h === p0.h, 'undo restores the page: ' + JSON.stringify(p2));
  h.assert(Math.abs(b2.w - b0.w) < 0.5 && JSON.stringify(b2.crop) === JSON.stringify(b0.crop), 'undo restores the photo');
  h.assert.noErrors(page, [/404/]);
};

cases['base photo: free crop by a handle gives a page of the crop size'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop');
  const p0 = await pageOf(page), b0 = await baseOf(page);
  await page.evaluate((id) => { const c = window.LEStudio; c.scene.select([id]); c.startCrop(id); }, b0.id);
  const e = await h.handleBox(page, 'e', '.le-crop');
  h.assert(e, 'crop handle');
  await h.drag(page, e, { x: e.x - 150, y: e.y });
  await page.evaluate(() => window.LEStudio.scene.setTool('select'));
  const p1 = await pageOf(page), b1 = await baseOf(page);
  h.assert(p1.w < p0.w - 20 && p1.h === p0.h, 'page narrowed to the crop: ' + JSON.stringify([p0, p1]));
  h.assert(Math.abs(b1.w - p1.w) < 0.5 && Math.abs(b1.h - p1.h) < 0.5 && Math.abs(b1.x) < 0.5, 'photo fills the page');
  const info = await exportSize(page, h);
  h.assert(info.w === p1.w && info.h === p1.h, 'PNG matches the crop: ' + JSON.stringify(info));
  await page.evaluate(() => window.LEStudio.scene.undo());
  const p2 = await pageOf(page);
  h.assert(p2.w === p0.w && p2.h === p0.h, 'undo restores the page');
};

cases['photo layer in a bigger design: 1:1 keeps the page and stays inside it'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop');
  await page.evaluate(() => { const c = window.LEStudio; c.newDesign(1000, 600, 'Poster'); });
  await page.waitForTimeout(300);
  await h.addPhoto(page);
  const id = await page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'image').slice(-1)[0].id);
  const p0 = await pageOf(page);
  await page.evaluate(() => { const c = window.LEStudio; c.patch(c.scene.layers().filter((l) => l.type === 'image').slice(-1)[0].id, { x: 100, y: 100, w: 900, h: 500 }); });
  await page.evaluate((id) => { const c = window.LEStudio; c.scene.select([id]); c.startCrop(id); c.cropRatio(1); }, id);
  await page.evaluate(() => window.LEStudio.scene.setTool('select'));
  const p1 = await pageOf(page), l = await L(page, id);
  h.assert(p1.w === p0.w && p1.h === p0.h, 'page unchanged: ' + JSON.stringify(p1));
  h.assert(Math.abs(l.w - l.h) < 1, 'layer is square: ' + l.w + 'x' + l.h);
  h.assert(l.x >= -0.5 && l.y >= -0.5 && l.x + l.w <= p1.w + 0.5 && l.y + l.h <= p1.h + 0.5, 'inside the page: ' + JSON.stringify([l.x, l.y, l.w, l.h]));
};

module.exports = cases;
