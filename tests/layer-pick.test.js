'use strict';
/* Words stay clickable under large decorations.
   Data: no template has a decoration covering 35% of the page, or 30% of some words, on top of those words
   (scripts/template-layer-order.js --check; the build applies the same rule).
   Canvas (le-objects.js hitTest): a click on words under a page-size sticker picks the words; a second click there picks
   the sticker, Alt+click picks it straight away; a double-click still edits the words. With the sticker selected, its
   floating bar does not sit on the words. */
const cases = {};

const STAR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><circle cx="10" cy="10" r="6" fill="#C9A227"/><circle cx="90" cy="88" r="6" fill="#C9A227"/><path d="M50 4 L60 40 L96 40 L66 60 L78 96 L50 74 L22 96 L34 60 L4 40 L40 40 Z" fill="none" stroke="#B03030" stroke-width="1"/></svg>';

cases['templates: no large decoration sits on top of the words it covers'] = async ({ h }) => {
  const T = require('../scripts/template-layer-order.js');
  const rows = T.scan();
  h.assert(rows.length === 0, rows.length + ' template page(s) have a decoration over their words: ' +
    rows.slice(0, 8).map((r) => r.id + ' (' + r.blockers.map((b) => b.id).join(', ') + ')').join('; ') + '. Run node scripts/template-layer-order.js --write');
  /* The rule itself: a page-size graphic above words goes right below them; a frame over a photo stays above the photo. */
  const page = { width: 1000, height: 1000, layers: [
    { id: 'bg', type: 'shape', x: 0, y: 0, w: 1000, h: 1000 },
    { id: 'photo', type: 'image', x: 100, y: 100, w: 400, h: 400 },
    { id: 'title', type: 'text', x: 100, y: 600, w: 800, h: 120 },
    { id: 'sprig', type: 'svg', x: 120, y: 610, w: 40, h: 40 },
    { id: 'art', type: 'svg', x: 0, y: 0, w: 1000, h: 1000 },
    { id: 'frame', type: 'svg', x: 90, y: 90, w: 420, h: 420 }
  ] };
  const r = T.reorderPage(page);
  h.assert.equal(page.layers.map((l) => l.id).join(), 'bg,photo,art,title,sprig,frame', 'the page-size graphic goes below the words; the small sprig and the frame stay');
  h.assert.equal(r.moved.join(), 'art');
  h.assert.equal(T.findBlockers(page).length, 0, 'nothing left to move');
};

async function setup(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 0);
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '9'); } catch (e) {} });
  const d = await h.doc(page);
  const [text, art] = await h.addLayers(page, [
    { type: 'text', text: 'MERRY CHRISTMAS', x: d.width * 0.15, y: d.height * 0.4, w: d.width * 0.7, h: d.height * 0.14, size: Math.round(d.height * 0.08) },
    { type: 'svg', svg: STAR, name: 'Page art', x: 0, y: 0, w: d.width, h: d.height }
  ]);
  await page.evaluate(() => { window.LEStudio.scene.select([]); if (window.LEStudio.S.panel) window.LEStudio.closePanel(); });
  await page.waitForTimeout(600);
  return { page, text, art };
}
const sel = (h, page) => h.selection(page).then((s) => s.join());

cases['desktop: a click on words under a page-size sticker picks the words; again picks the sticker; Alt+click picks it'] = async ({ browser, base, h }) => {
  const { page, text, art } = await setup(h, browser, base);
  const ids = await page.evaluate(() => window.LEStudio.scene.layers().map((l) => l.id));
  h.assert(ids.indexOf(art) > ids.indexOf(text), 'the sticker is above the words');
  const p = await h.centerOf(page, text);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(650);
  h.assert.equal(await sel(h, page), text, 'first click: the words');
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(650);
  h.assert.equal(await sel(h, page), art, 'second click at the same spot: the sticker');
  /* With the sticker selected, its floating bar stays off the words. */
  const clash = await page.evaluate((tid) => {
    const m = document.getElementById('sx-mini');
    if (!m || m.hidden) return null;
    const a = m.getBoundingClientRect(), b = window.LEStudio.scene.screenRect(tid);
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }, text);
  h.assert(clash !== true, 'the floating bar does not cover the words');
  /* Zoomed in until the sticker fills the stage: the bar goes on top of it, but not on the words (words at the bottom). */
  const zoomed = await page.evaluate(([tid]) => {
    const c = window.LEStudio, sc = c.scene, st = document.getElementById('sx-stage').getBoundingClientRect();
    const d = sc.toJSON();
    sc.update(tid, { y: d.height * 0.8 });
    const z = Math.max(st.width / d.width, st.height / d.height) * 1.02;
    sc.setView(z, st.width / 2 - d.width * z / 2, st.height - d.height * z * 0.92);
    c.placeMini();
    const m = document.getElementById('sx-mini'), a = m.getBoundingClientRect(), b = sc.screenRect(tid);
    return { hidden: m.hidden, words: [b.top - st.top, b.bottom - st.top, st.height], clash: a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top };
  }, [text]);
  h.assert(!zoomed.hidden && !zoomed.clash, 'zoomed in, the floating bar shows and keeps off the words: ' + JSON.stringify(zoomed));
  await page.evaluate(() => window.LEStudio.fit ? window.LEStudio.fit() : window.LEStudio.cmd('fit'));
  await page.evaluate(([tid, y]) => window.LEStudio.scene.update(tid, { y }), [text, (await h.doc(page)).height * 0.4]);
  await page.waitForTimeout(300);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(650);
  h.assert.equal(await sel(h, page), text, 'third click: the words again');
  /* Away from the words the sticker is picked as before. */
  const r = await h.rect(page, art);
  await page.mouse.click(r.left + r.width * 0.5, r.top + r.height * 0.08);
  await page.waitForTimeout(650);
  h.assert.equal(await sel(h, page), art, 'a click on the sticker away from the words picks the sticker');
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.keyboard.down('Alt');
  await page.mouse.click(p.x, p.y);
  await page.keyboard.up('Alt');
  await page.waitForTimeout(650);
  h.assert.equal(await sel(h, page), art, 'Alt+click picks the sticker');
  /* Dragging the selected sticker from over the words moves the sticker, not the words. */
  const before = await page.evaluate((i) => { const l = window.LEStudio.scene.layers().find((x) => x.id === i); return [l.x, l.y]; }, text);
  await h.drag(page, p, { x: p.x + 40, y: p.y + 30 });
  await page.waitForTimeout(400);
  const after = await page.evaluate(([a, t]) => { const L = window.LEStudio.scene.layers(); const f = (i) => L.find((x) => x.id === i); return { art: [f(a).x, f(a).y], text: [f(t).x, f(t).y], sel: window.LEStudio.scene.selection().join() }; }, [art, text]);
  h.assert.equal(after.sel, art, 'the sticker stays selected while dragged');
  h.assert(after.art[0] > 0 && after.art[1] > 0, 'the sticker moved: ' + after.art);
  h.assert.equal(after.text.join(), before.join(), 'the words did not move');
  h.assert.noErrors(page);
};

cases['desktop: a double-click on words under a sticker edits the words'] = async ({ browser, base, h }) => {
  const { page, text } = await setup(h, browser, base);
  const p = await h.centerOf(page, text);
  await page.mouse.dblclick(p.x, p.y);
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => ({ editing: !!window.LEStudio.S.editing, sel: window.LEStudio.scene.selection().join() }));
  h.assert(st.editing, 'the words are being edited');
  h.assert.equal(st.sel, text);
  h.assert.noErrors(page);
};

cases['phone: a tap on words under a page-size sticker picks the words'] = async ({ browser, base, h }) => {
  const { page, text, art } = await setup(h, browser, base, 'phone');
  const p = await h.centerOf(page, text);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(700);
  h.assert.equal(await sel(h, page), text, 'tap: the words');
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(700);
  const s = await sel(h, page);
  h.assert(s === art || s === text, 'a second tap keeps a sensible selection: ' + s);
  h.assert.noErrors(page);
};

module.exports = cases;
