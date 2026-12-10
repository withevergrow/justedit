'use strict';
/* Phone and touch-tablet journeys (Dec 2026 touch deep dive): the page stays still under the finger, a tap on selected words
   types, two fingers resize and turn the selected thing, the colour sheet shows what is being coloured, finger-sized
   controls in sheets and on the start screen, and a tablet's text toolbar is not hidden under the open panel. */
const cases = {};

/* Two fingers on the screen through CDP: spread from d0 to d1 px about c, turning by `turn` radians. */
async function pinch(page, c, d0, d1, turn) {
  const cdp = await page.context().newCDPSession(page);
  const pts = (d, a) => [{ x: c.x - Math.cos(a) * d / 2, y: c.y - Math.sin(a) * d / 2, id: 1 }, { x: c.x + Math.cos(a) * d / 2, y: c.y + Math.sin(a) * d / 2, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0, 0) });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + (d1 - d0) * i / 10, (turn || 0) * i / 10) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(300);
}

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';

  cases[tag + ' tapping words keeps them under the finger while the sheet rises, and a second tap on them starts typing'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [, t] = await h.addLayers(page, [
      { type: 'shape', shape: 'rectangle', x: 0, y: 0, w: 1080, h: 1080, fill: { type: 'solid', color: '#1E6B45' } },
      { type: 'text', text: 'Big sale today', x: 140, y: 520, w: 800, h: 140, size: 110 }
    ]);
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await page.waitForTimeout(500);
    const c0 = await h.centerOf(page, t);
    await page.touchscreen.tap(c0.x - 60, c0.y);
    await page.waitForTimeout(1000);   /* the sheet's rise and any refit are over */
    h.assert.equal((await h.selection(page)).join(), t, 'the words are selected');
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.sheet), 'peek', 'the sheet peeks');
    const c1 = await h.centerOf(page, t);
    h.assert(Math.abs(c1.y - c0.y) < 3 && Math.abs(c1.x - c0.x) < 3, 'the words did not move: ' + JSON.stringify([c0, c1]));
    await page.touchscreen.tap(c1.x - 60, c1.y);
    await page.waitForTimeout(900);
    h.assert(await page.evaluate(() => !!window.LEStudio.scene._editing), 'a tap on the selected words starts typing');
    h.assert.equal((await h.selection(page)).join(), t, 'still the words, not the shape under them');
    h.assert.noErrors(page);
  };

  cases[tag + ' a tap on a selected photo or shape does not start typing, and a tap on other words only selects them'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [a, t] = await h.addLayers(page, [
      { type: 'shape', shape: 'rectangle', x: 100, y: 100, w: 400, h: 300 },
      { type: 'text', text: 'Hello', x: 140, y: 700, w: 800, h: 140, size: 110 }
    ]);
    await h.select(page, [a]);
    await page.waitForTimeout(700);
    let c = await h.centerOf(page, a);
    await page.touchscreen.tap(c.x, c.y);
    await page.waitForTimeout(500);
    h.assert(!(await page.evaluate(() => !!window.LEStudio.scene._editing)), 'no typing on a shape');
    c = await h.centerOf(page, t);
    await page.touchscreen.tap(c.x - 60, c.y);
    await page.waitForTimeout(700);
    h.assert.equal((await h.selection(page)).join(), t, 'the words are selected');
    h.assert(!(await page.evaluate(() => !!window.LEStudio.scene._editing)), 'one tap on unselected words only selects them');
  };

  cases[tag + ' two fingers on the selected thing resize it about its middle and turn it (one undo each); two fingers elsewhere zoom the page'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [a] = await h.addLayers(page, [{ type: 'shape', shape: 'rectangle', x: 340, y: 340, w: 400, h: 400 }]);
    await h.select(page, [a]);
    await page.evaluate(() => { if (window.LEStudio.S.panel) window.LEStudio.closePanel(); });
    await page.waitForTimeout(700);
    const z0 = await page.evaluate(() => window.LEStudio.scene.view().zoom);
    const u0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
    await pinch(page, await h.centerOf(page, a), 60, 120, 0);
    let l = (await h.layers(page))[0];
    h.assert(Math.abs(l.w - 800) < 8 && Math.abs(l.h - 800) < 8, 'twice the size: ' + [l.w, l.h]);
    h.assert(Math.abs(l.x + l.w / 2 - 540) < 4 && Math.abs(l.y + l.h / 2 - 540) < 4, 'about its middle: ' + [l.x, l.y]);
    h.assert(!l.rotation, 'a plain pinch does not tilt it: ' + l.rotation);
    h.assert.equal(await page.evaluate(() => window.LEStudio.scene.view().zoom), z0, 'the page zoom did not change');
    await pinch(page, await h.centerOf(page, a), 90, 90, Math.PI / 4);
    l = (await h.layers(page))[0];
    h.assert(Math.abs(l.rotation - 45) < 1, 'turned 45 degrees: ' + l.rotation);
    h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), u0 + 2, 'one undo step per gesture');
    await page.evaluate(() => window.LEStudio.scene.undo());
    l = (await h.layers(page))[0];
    h.assert(!l.rotation && Math.abs(l.w - 800) < 8, 'undo takes back the turn only');
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => { const r = document.getElementById('sx-stage').getBoundingClientRect(); return { x: r.left + 40, y: r.top + 30 }; });
    await pinch(page, st, 40, 120, 0);
    h.assert(await page.evaluate((z) => window.LEStudio.scene.view().zoom > z * 1.5, z0), 'two fingers on empty canvas zoom the page');
    h.assert.noErrors(page);
  };

  cases[tag + ' the colour sheet reaches both edges, has a finger-sized Close, and the words being coloured show above it'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hello shop', x: 140, y: 820, w: 800, h: 140, size: 110 }]);
    await h.select(page, [t]);
    await page.waitForTimeout(800);
    const v0 = await page.evaluate(() => window.LEStudio.scene.view());
    await page.locator('#sx-tool [data-cmd=textColor]').tap();
    await page.waitForSelector('.sx-pop.is-color.is-on');
    await page.waitForTimeout(600);
    const r = await page.evaluate((id) => {
      const p = document.querySelector('.sx-pop').getBoundingClientRect(); const s = window.LEStudio.scene.screenRect(id);
      const x = document.querySelector('.sx-pop .sx-pop-x, .sx-pop .sx-pop-gx').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('.sx-pop .sx-cp-tabs button')].map((b) => b.getBoundingClientRect().height);
      return { left: p.left, right: p.right, vw: innerWidth, top: p.top, selBottom: s.bottom, selTop: s.top, closeH: x.height, tabs: tabs };
    }, t);
    h.assert(r.left <= 0.5 && Math.abs(r.right - r.vw) <= 0.5, 'edge to edge: ' + JSON.stringify(r));
    h.assert(r.closeH >= 44, 'Close is finger-sized: ' + r.closeH);
    h.assert(r.tabs.length && r.tabs.every((x) => x >= 40), 'Solid / Gradient / Palettes are 40 px: ' + r.tabs);
    h.assert(r.selBottom <= r.top && r.selTop >= 52, 'the words show above the sheet: ' + JSON.stringify(r));
    await page.locator('.sx-pop .sx-pop-x, .sx-pop .sx-pop-gx').first().tap();
    await page.waitForTimeout(700);
    const v1 = await page.evaluate(() => window.LEStudio.scene.view());
    h.assert(Math.abs(v1.panY - v0.panY) < 1 && Math.abs(v1.zoom - v0.zoom) < 1e-6, 'the page slides back when it closes: ' + [v0.panY, v1.panY]);
    h.assert.noErrors(page);
  };

  cases[tag + ' small controls in sheets and on the start screen are finger-sized (See all, Hide, chips, Download sizes, template groups)'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const small = () => page.evaluate(() => [...document.querySelectorAll('#sx-panel-body button, #sx-panel-body [role=tab]')].filter((e) => {
      const r = e.getBoundingClientRect(); return e.offsetParent && r.width && r.bottom > 0 && r.top < innerHeight && r.height < 40 && !e.closest('.sx-sw');
    }).map((e) => e.className + ':' + e.textContent.trim().slice(0, 16) + ':' + Math.round(e.getBoundingClientRect().height)));
    for (const id of ['elements', 'text', 'templates', 'export']) {
      await h.openPanel(page, id);
      await page.waitForTimeout(600);
      const s = await small();
      h.assert.equal(s.length, 0, id + ': controls under 40 px tall: ' + s.join(' | '));
    }
    const home = await h.open(browser, base, '/studio/', vp);
    await home.waitForSelector('#sx-start .sh-chip');
    const chips = await home.evaluate(() => [...document.querySelectorAll('#sx-start .sh-chip, #sx-start .sh-link')].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
    h.assert(chips.length && chips.every((x) => x >= 40), 'start screen chips and links are 40 px or more: ' + chips);
  };
});

cases['touch tablet: with a panel open the text toolbar starts beside it (nothing under the panel), and typing shows Done'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'tablet', 'Instagram post');
  const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hello shop', x: 140, y: 400, w: 800, h: 160, size: 120 }]);
  await h.select(page, [t]);
  await page.evaluate(() => window.LEStudio.openPanel('text'));
  await page.waitForTimeout(900);
  const covered = () => page.evaluate(() => [...document.querySelectorAll('#sx-tool button')].filter((b) => b.offsetParent).filter((b) => {
    const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(top && (top === b || b.contains(top)));
  }).map((b) => b.dataset.cmd));
  const c0 = await covered();
  h.assert.equal(c0.length, 0, 'toolbar buttons under the open panel: ' + c0.join());
  h.assert(await page.locator('#sx-tool [data-cmd=font]').isVisible(), 'Font is on the toolbar');
  await page.evaluate((id) => window.LEStudio.startTextEdit(id), t);
  await page.waitForTimeout(600);
  const done = page.locator('#sx-tool [data-cmd=textDone]');
  h.assert(await done.isVisible(), 'Done is on the toolbar while typing');
  await done.tap();
  await page.waitForTimeout(400);
  h.assert(!(await page.evaluate(() => !!window.LEStudio.scene._editing)), 'Done finishes typing');
  h.assert.noErrors(page);
};

module.exports = cases;
