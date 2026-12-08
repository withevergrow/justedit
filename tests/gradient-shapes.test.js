'use strict';
/* Gradients as shapes (assets/js/le-studio-gradshapes.js, addShape in le-studio-gradients.js): Elements → Gradients lists every
   background gradient with a real thumbnail; a tap or a drop adds a shape filled with it (one undo step); a row of chips picks the
   shape; "Add as a shape" on a preset in Background → Gradient does the same. */
const cases = {};

async function studio(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date('2026-07-10T10:00:00'));
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); localStorage.removeItem('le-gradshape'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  return page;
}
async function gradientsPage(h, page) {
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-row[data-cat="gradients"] .pk-shelf-more', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('.el-row[data-cat="gradients"] .pk-shelf-more').click());
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .gs-tile', { timeout: 30000 });
}
const TOP = '#sx-panel-body .pk-page.is-top';
const undoN = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const shapes = (page) => page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'shape').map((l) => ({ shape: l.shape, fill: l.fill && l.fill.type, id: l.fill && l.fill.gradient && l.fill.gradient.id, x: l.x, y: l.y, w: l.w, h: l.h, name: l.name })));
const pageSize = (page) => page.evaluate(() => { const d = window.LEStudio.doc(); return { w: d.width, h: d.height }; });

cases['Elements → Gradients: every background gradient is a tile with a real thumbnail, a shape row above them'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await gradientsPage(h, page);
  const info = await page.evaluate(() => {
    const G = window.LE.grad, ids = new Set(G.presets.map((p) => p.id).concat(G.studioPresets.map((p) => p.id)));
    const top = document.querySelector('#sx-panel-body .pk-page.is-top');
    return { total: ids.size, label: top.querySelector('.gs-shape .pk-chips').getAttribute('aria-label'), chips: [...top.querySelectorAll('.gs-shape .pk-chips > *')].map((n) => n.textContent.trim()), pressed: [...top.querySelectorAll('.gs-shape [aria-pressed="true"],.gs-shape [aria-checked="true"]')].map((n) => n.textContent.trim()) };
  });
  h.assert(info.total >= 170, 'presets and grainy looks: ' + info.total);
  h.assert.equal(info.chips.join(','), 'Rectangle,Circle,Blob,Arch,Star', 'the shape choices');
  h.assert.equal(info.pressed.join(','), 'Rectangle', 'Rectangle is the default');
  await page.locator(TOP + ' .gs-more').click();
  const n = await page.locator(TOP + ' .gs-grid:not(.gs-cgrid) .gs-tile').count();
  h.assert.equal(n, info.total, 'Show all lists every preset');
  /* thumbnails are drawn by the engine, not blank */
  await page.waitForFunction((sel) => {
    const vis = [...document.querySelectorAll(sel + ' .gs-tile .gs-art')].filter((x) => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    return vis.length >= 4 && vis.every((x) => /url\(/.test(x.style.backgroundImage));
  }, TOP, { timeout: 20000 });
  const names = await page.evaluate((sel) => [...document.querySelectorAll(sel + ' .gs-tile')].slice(0, 5).map((t) => t.getAttribute('aria-label')), TOP);
  h.assert(names.every((x) => /^Add .+ as a shape$/.test(x)), 'named for screen readers: ' + names[0]);
  h.assert.noErrors(page);
};

cases['Elements → Gradients: the classic gradients are their own shelf after the rich ones, with real thumbnails and the same tap, drag and right-click'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await gradientsPage(h, page);
  const info = await page.evaluate((sel) => {
    const top = document.querySelector(sel), secs = [...top.querySelectorAll('.gs-sec')];
    return { n: window.LEStudioGradients.classicList().length, order: secs.map((x) => x.classList.contains('gs-classic') ? 'classic' : 'rich').join(','), title: (top.querySelector('.gs-classic h3') || {}).textContent };
  }, TOP);
  h.assert(info.n >= 80, 'the classic set: ' + info.n);
  h.assert.equal(info.order, 'rich,classic', 'classic comes after the rich shelf');
  h.assert.equal(info.title, 'Classic gradients');
  await page.locator(TOP + ' .gs-cmore').click();
  h.assert.equal(await page.locator(TOP + ' .gs-classic .gs-tile').count(), info.n, 'Show all lists every classic gradient');
  await page.locator(TOP + ' .gs-classic .gs-tile').first().scrollIntoViewIfNeeded();
  await page.waitForFunction((sel) => { const t = document.querySelector(sel + ' .gs-classic .gs-tile .gs-art'); return t && /url\(/.test(t.style.backgroundImage); }, TOP, { timeout: 20000 });
  /* tap */
  const before = await undoN(page);
  await page.locator(TOP + ' .gs-classic .gs-tile').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'));
  let s = await shapes(page);
  h.assert(s.length === 1 && s[0].fill === 'rich' && /^classic-/.test(s[0].id), 'a classic gradient shape: ' + JSON.stringify(s));
  h.assert.equal((await undoN(page)) - before, 1, 'one undo step');
  /* every classic type converts to a valid fill */
  const ok = await page.evaluate(() => { const G = window.LEStudioGradients, bad = []; const types = {}; G.classicList().forEach((g) => { types[g.type] = 1; const sp = G.classicSpec(g); if (!sp || sp.colors.length < 2) bad.push(g.id); }); return { bad, types: Object.keys(types).sort().join(',') }; });
  h.assert(!ok.bad.length, 'unconvertible: ' + ok.bad.join(','));
  /* drop */
  const id = await page.locator(TOP + ' .gs-classic .gs-tile').nth(3).getAttribute('data-id');
  h.assert(/^classic:/.test(id), 'classic id: ' + id);
  await page.evaluate((id) => {
    const dt = new DataTransfer();
    dt.setData('text/x-le-el', JSON.stringify({ kind: 'gradshape', classic: true, id: id.replace(/^classic:/, '') }));
    document.getElementById('sx-stage').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, clientX: 200, clientY: 200, bubbles: true, cancelable: true }));
  }, id);
  await page.waitForFunction(() => window.LEStudio.scene.layers().filter((l) => l.type === 'shape').length === 2, null, { timeout: 10000 });
  /* right-click */
  await page.locator(TOP + ' .gs-classic .gs-tile').nth(2).click({ button: 'right' });
  await page.locator('.pk-pop [role="menuitem"]', { hasText: 'Add as a shape' }).click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().filter((l) => l.type === 'shape').length === 3, null, { timeout: 10000 });
  h.assert.noErrors(page);
};

cases['Background → Gradient → Classic: right-click a classic preset → Add as a shape; the page background does not change'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.need(page, ['background', 'gradients']);
  await h.openPanel(page, 'background', { tab: 'gradients' });
  await page.waitForSelector('#sx-panel-body .sxb-classic', { timeout: 20000 });
  await page.evaluate(() => { document.querySelector('#sx-panel-body .sxb-classic').open = true; });
  await page.waitForSelector('#sx-panel-body .sxb-classic .sx-grad', { timeout: 10000 });
  const bgBefore = await page.evaluate(() => JSON.stringify(window.LEStudio.scene.toJSON().background));
  const before = await undoN(page);
  await page.locator('#sx-panel-body .sxb-classic .sx-grad').nth(1).click({ button: 'right' });
  await page.locator('.pk-pop [role="menuitem"]', { hasText: 'Add as a shape' }).click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'), null, { timeout: 10000 });
  const s = await shapes(page);
  h.assert(s.length === 1 && s[0].fill === 'rich', 'a gradient shape: ' + JSON.stringify(s));
  h.assert.equal((await undoN(page)) - before, 1, 'one undo step');
  h.assert.equal(await page.evaluate(() => JSON.stringify(window.LEStudio.scene.toJSON().background)), bgBefore, 'the page background is unchanged');
  h.assert.noErrors(page);
};

cases['a tap adds a rounded rectangle in the page centre filled with the gradient: one undo step, then any shape keeps it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await gradientsPage(h, page);
  const before = await undoN(page);
  await page.locator(TOP + ' .gs-tile').nth(1).click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'));
  const s = await shapes(page), pg = await pageSize(page);
  h.assert.equal(s.length, 1, 'one layer');
  h.assert.equal(s[0].shape, 'rounded-rectangle', 'a rounded rectangle');
  h.assert.equal(s[0].fill, 'rich', 'a gradient fill');
  h.assert(s[0].id, 'it names its gradient');
  h.assert(Math.abs(s[0].x + s[0].w / 2 - pg.w / 2) < 3 && Math.abs(s[0].y + s[0].h / 2 - pg.h / 2) < 3, 'in the centre: ' + JSON.stringify(s[0]));
  h.assert(s[0].w > pg.w * 0.4 && s[0].w < pg.w && s[0].h > pg.h * 0.2, 'nicely sized');
  h.assert.equal((await undoN(page)) - before, 1, 'one undo step');
  await page.evaluate(() => window.LEStudio.cmd('undo'));
  h.assert.equal((await shapes(page)).length, 0, 'undo removes it whole');
  await page.evaluate(() => window.LEStudio.cmd('redo'));
  /* turn it into a star: the gradient stays */
  await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'shape'); c.patch(l.id, { shape: 'star' }); });
  const t = await shapes(page);
  h.assert(t[0].shape === 'star' && t[0].fill === 'rich' && t[0].id === s[0].id, 'another shape keeps the gradient: ' + JSON.stringify(t[0]));
  h.assert.noErrors(page);
};

cases['the shape chips choose the next shape and are remembered'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await gradientsPage(h, page);
  for (const label of ['Circle', 'Blob', 'Arch', 'Star']) {
    await page.locator(TOP + ' .gs-shape .pk-chips > *', { hasText: label }).first().click();
    await page.locator(TOP + ' .gs-tile').first().click();
  }
  const s = await shapes(page);
  h.assert.equal(s.map((x) => x.shape).join(','), 'ellipse,blob,arch,star', 'each tap used the chosen shape');
  h.assert(s.every((x) => x.fill === 'rich'), 'all filled with a gradient');
  const saved = await page.evaluate(() => localStorage.getItem('le-gradshape'));
  h.assert.equal(saved, '"star"', 'remembered');
  /* a new visit to the page shows it chosen */
  await page.locator('#sx-panel-head .pk-back').click();
  await page.evaluate(() => document.querySelector('.el-row[data-cat="gradients"] .pk-shelf-more').click());
  await page.waitForSelector(TOP + ' .gs-shape', { timeout: 20000 });
  const on = await page.evaluate((sel) => [...document.querySelectorAll(sel + ' .gs-shape [aria-pressed="true"],' + sel + ' .gs-shape [aria-checked="true"]')].map((n) => n.textContent.trim()).join(','), TOP);
  h.assert.equal(on, 'Star', 'the choice shows again');
  h.assert.noErrors(page);
};

cases['dropping a gradient on the canvas places it where it is dropped'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await gradientsPage(h, page);
  const id = await page.locator(TOP + ' .gs-tile').nth(2).getAttribute('data-id');
  const spot = await page.evaluate(() => { const r = document.getElementById('sx-stage').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.3 }; });
  await page.evaluate(({ id, spot }) => {
    const dt = new DataTransfer();
    dt.setData('text/x-le-el', JSON.stringify({ kind: 'gradshape', id }));
    const st = document.getElementById('sx-stage');
    st.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, clientX: spot.x, clientY: spot.y, bubbles: true, cancelable: true }));
  }, { id, spot });
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'), null, { timeout: 10000 });
  const s = (await shapes(page))[0], pg = await pageSize(page);
  h.assert.equal(s.id, id, 'the dropped gradient');
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  h.assert(cx < pg.w * 0.45 && cy < pg.h * 0.45, 'near where it was dropped, not the centre: ' + Math.round(cx) + ',' + Math.round(cy));
  h.assert.noErrors(page);
};

cases['Background → Gradient: right-click a preset → Add as a shape; the page background does not change'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.need(page, ['background', 'gradients']);
  await h.openPanel(page, 'background', { tab: 'gradients' });
  await page.waitForSelector('#sx-panel-body .sxg-featured .sxg-tile', { timeout: 20000 });
  const bgBefore = await page.evaluate(() => JSON.stringify(window.LEStudio.scene.toJSON().background));
  const before = await undoN(page);
  await page.locator('#sx-panel-body .sxg-featured .sxg-tile').nth(1).click({ button: 'right' });
  await page.locator('.pk-pop [role="menuitem"]', { hasText: 'Add as a shape' }).click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'));
  const s = await shapes(page);
  h.assert(s.length === 1 && s[0].fill === 'rich', 'a gradient shape: ' + JSON.stringify(s));
  h.assert.equal((await undoN(page)) - before, 1, 'one undo step');
  h.assert.equal(await page.evaluate(() => JSON.stringify(window.LEStudio.scene.toJSON().background)), bgBefore, 'the page background is unchanged');
  /* the page's own gradient has the button too */
  await page.evaluate(() => window.LEStudioGradients.applyPage(LE.grad.preset('mesh-champagne').spec));
  await h.openPanel(page, 'background', { tab: 'gradients' });
  await page.waitForSelector('#sx-panel-body .sxg-cur-shape', { timeout: 10000 });
  await page.locator('#sx-panel-body .sxg-cur-shape').click();
  h.assert.equal((await shapes(page)).length, 2, 'the current gradient added as a shape');
  h.assert.noErrors(page);
};

cases['Elements home: the Gradients row shows real gradient tiles that add shapes'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-row[data-cat="gradients"]', { timeout: 20000 });
  await page.locator('.el-row[data-cat="gradients"]').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('.el-row[data-cat="gradients"] .el-item img').length >= 3, null, { timeout: 20000 });
  await page.locator('.el-row[data-cat="gradients"] .el-item').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'));
  const s = await shapes(page);
  h.assert(s[0].fill === 'rich' && s[0].shape === 'rounded-rectangle', 'a gradient shape: ' + JSON.stringify(s[0]));
  h.assert.noErrors(page);
};

cases['phone 360: no sideways scroll, 44 px targets, a tap adds the shape'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await gradientsPage(h, page);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const small = await page.evaluate((sel) => [...document.querySelectorAll(sel + ' .gs-shape .pk-chips > *, ' + sel + ' .gs-tile')].filter((n) => n.getClientRects().length).map((n) => ({ t: n.textContent.trim() || n.getAttribute('data-id'), w: n.getBoundingClientRect().width, h: n.getBoundingClientRect().height })).filter((r) => r.w < 43.5 || r.h < 43.5), TOP);
  h.assert(!small.length, 'small targets: ' + JSON.stringify(small.slice(0, 3)));
  const fits = await page.evaluate((sel) => [...document.querySelectorAll(sel + ' .gs-shape .pk-chips > *')].every((n) => n.getBoundingClientRect().right <= window.innerWidth + 1), TOP);
  h.assert(fits, 'the shape chips fit the width');
  await page.locator(TOP + ' .gs-tile').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'shape'));
  h.assert.equal((await shapes(page)).length, 1, 'added');
  h.assert.noErrors(page);
};

module.exports = cases;
