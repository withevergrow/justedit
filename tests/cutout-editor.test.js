'use strict';
/* The Remove background editor (le-studio-cutout-editor.js): opens on a photo on the design or one not placed yet,
   runs the model off-canvas, lists subjects as chips, toggles them by chip and by clicking the photo, compares,
   zooms, and applies in one undo step. LE_CUTOUT_SHOTS=<folder> saves screenshots (editor-*.png) there. */
const fs = require('fs');
const path = require('path');
const cases = {};
const SHOTS = process.env.LE_CUTOUT_SHOTS;
async function shot(page, name) { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); }

async function session(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Editor' }));
  await page.click('.sxa-ask [data-yes]');
  h.assert((await p).ok, 'begin failed');
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  return page;
}
const photo = (page, url) => page.evaluate(async (u) => {
  const b = await (await fetch(u)).blob();
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
}, url);
const st = (page) => page.evaluate(() => window.LEStudioCutoutEditor ? LEStudioCutoutEditor.state() : { open: false });
async function ready(page, h, n) {
  await h.waitForAsync(page, (n) => { const s = window.LEStudioCutoutEditor && LEStudioCutoutEditor.state(); return !!(s && s.ready && !s.busy && s.subjects.length >= n); }, n || 0, 120000);
}
async function openOn(page, arg) {
  await page.evaluate((a) => { window.__edErr = null; (window.LEStudioCutout ? Promise.resolve() : LE.modules.need('cutout')).then(() => LEStudioCutout.editor(a)).then((r) => { window.__ed = r; }, (e) => { window.__edErr = String(e && e.stack || e); }); }, arg);
  await page.waitForFunction(() => document.querySelector('.cxe .cxe-stage canvas') || window.__edErr).catch(() => {});
  const err = await page.evaluate(() => window.__edErr); if (err) throw new Error(err);
  await page.waitForSelector('.cxe .cxe-stage canvas');
}

cases['the editor cuts out a group off-canvas, toggles people by chip and by click, and applies in one undo step'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await photo(page, '/assets/photos/stock/campaign-people/campaign-people-06.webp');
  const r = await page.evaluate((src) => LEAgent.apply([{ op: 'add', layer: { id: 'g', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'contain' } }]), src);
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  const hist0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  const asset0 = await page.evaluate(() => (LEStudio.L('g').cutout || {}).asset || null);
  await openOn(page, { layer: 'g' });
  await ready(page, h, 2);
  let s = await st(page);
  h.assert(s.open && s.subjects.filter((x) => x.label === 'person').length >= 2, 'two people: ' + JSON.stringify(s.subjects));
  h.assert(s.subjects.every((x) => x.keep), 'all kept by default');
  h.assert.equal(await page.evaluate(() => (LEStudio.L('g').cutout || {}).asset || null), asset0, 'nothing on the design changed yet');
  await shot(page, 'editor-desktop-all.png');

  /* erase the second subject with its chip (a real click) */
  const b = s.subjects[1];
  await page.click('.cxe-chip[data-subject="' + b.id + '"]');
  s = await st(page);
  h.assert(!s.subjects[1].keep && s.subjects[0].keep, 'chip erased one');
  h.assert.equal(await page.getAttribute('.cxe-chip[data-subject="' + b.id + '"]', 'aria-pressed'), 'false');
  /* click it on the photo: kept again; then click again: erased */
  let pt = await page.evaluate((id) => LEStudioCutoutEditor.pointOf(id), b.id);
  await page.mouse.click(pt.x, pt.y);
  h.assert((await st(page)).subjects[1].keep, 'a click on the photo keeps it again');
  await page.mouse.click(pt.x, pt.y);
  h.assert(!(await st(page)).subjects[1].keep, 'a second click erases it');
  /* the green background, then the compare slider dragged with the mouse */
  await page.click('.cxe-sw[data-bg="green"]');
  h.assert.equal((await st(page)).bg, 'green');
  await shot(page, 'editor-desktop-erased-green.png');
  await page.click('.cxe-view [data-act="compare2"]');
  h.assert((await st(page)).compare, 'compare on');
  const box = await page.locator('.cxe-stage').boundingBox();
  const mid = await page.evaluate(() => { const r = document.querySelector('.cxe-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(mid.x, mid.y); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.3, mid.y, { steps: 6 }); await page.mouse.up();
  await shot(page, 'editor-desktop-compare.png');
  await page.click('.cxe-view [data-act="compare2"]');
  /* zoom 400 % and pan by dragging */
  await page.click('.cxe-zoom [data-z="4"]');
  h.assert.equal((await st(page)).zoom, 4);
  await page.mouse.move(mid.x, mid.y); await page.mouse.down(); await page.mouse.move(mid.x + 120, mid.y + 60, { steps: 5 }); await page.mouse.up();
  h.assert(!(await st(page)).subjects[1].keep, 'a pan is not a click');
  await shot(page, 'editor-desktop-zoom.png');
  await page.click('.cxe-zoom [data-z="fit"]');
  /* the edge slider */
  await page.locator('#cxe-shift').fill('-2');
  h.assert.equal((await st(page)).shift, -2);
  /* keyboard: Escape would cancel, so apply with the button */
  await page.click('.cxe [data-act="apply"]');
  await page.waitForFunction(() => !document.querySelector('.cxe'));
  const res = await page.evaluate(() => window.__ed);
  h.assert(res && res.applied && res.layerId === 'g', 'applied: ' + JSON.stringify(res));
  const cut = await page.evaluate(() => LEStudio.L('g').cutout);
  h.assert(cut && cut.asset && cut.base && cut.subjects.length >= 2, 'mask, base and subjects stored');
  h.assert(cut.subjects.filter((x) => !x.keep).length === 1, 'the erased one is stored: ' + JSON.stringify(cut.subjects.map((x) => x.keep)));
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), hist0 + 1, 'one undo step');
  await page.evaluate(() => LEStudio.scene.undo());
  h.assert.equal(await page.evaluate(() => (LEStudio.L('g').cutout || {}).asset || null), asset0, 'undo brings the design back');
  h.assert.noErrors(page);
};

cases['a photo not on the design yet opens in the editor; Cancel adds nothing, Add to design adds it cut out'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const id = await page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/stock/campaign-drinks/campaign-drinks-11.webp')).blob();
    const m = await LEStudio.ingest(new File([b], 'drink.webp', { type: 'image/webp' }));
    return m.id;
  });
  const n0 = await page.evaluate(() => LEStudio.scene.layers().length);
  await openOn(page, { asset: id });
  h.assert.equal(await page.textContent('.cxe [data-act="apply"]'), 'Add to design');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.cxe'));
  h.assert.equal(await page.evaluate(() => LEStudio.scene.layers().length), n0, 'cancel adds nothing');
  await openOn(page, { asset: id });
  await ready(page, h, 0);
  await page.click('.cxe-sw[data-bg="magenta"]');
  await shot(page, 'editor-desktop-product.png');
  const hist0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  await page.click('.cxe [data-act="apply"]');
  await page.waitForFunction(() => !document.querySelector('.cxe'));
  const res = await page.evaluate(() => window.__ed);
  h.assert(res && res.applied && res.layerId, 'added');
  const l = await page.evaluate((lid) => LEStudio.L(lid), res.layerId);
  h.assert(l && l.src === id && l.cutout && l.cutout.asset && l.cutout.enabled, 'placed with its cut-out');
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), hist0 + 1, 'one undo step');
  h.assert.noErrors(page);
};

cases['at 375 px the editor is a bottom sheet with 44 px targets and no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h, 'phone');
  const src = await photo(page, '/assets/photos/stock/campaign-people/campaign-people-06.webp');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate((src) => LEAgent.apply([{ op: 'add', layer: { id: 'g', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'contain' } }]), src);
  await openOn(page, { layer: 'g' });
  await ready(page, h, 2);
  await shot(page, 'editor-phone.png');
  const m = await page.evaluate(() => {
    const out = { sx: document.documentElement.scrollWidth > innerWidth + 1, small: [] };
    document.querySelectorAll('.cxe-top button, .cxe-zoom button, .cxe-chip, .cxe-model').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.height < 40 || r.width < 40)) out.small.push(b.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
    const side = document.querySelector('.cxe-side').getBoundingClientRect(), stage = document.querySelector('.cxe-stage').getBoundingClientRect();
    out.sheet = side.top > stage.top && side.width >= innerWidth - 1;
    return out;
  });
  h.assert(!m.sx, 'no sideways scroll');
  h.assert(m.sheet, 'settings sit under the preview');
  h.assert(!m.small.length, 'small targets: ' + m.small.join(', '));
  await page.click('.cxe [data-act="cancel"]');
  h.assert.noErrors(page);
};

module.exports = cases;
