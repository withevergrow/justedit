'use strict';
/* Small things that did not work, or did nothing, on a phone or at the ends of a control:
   - Gradients said "Right-click a gradient" on a phone; there the menu opens on press and hold (iPhone Safari sends no
     contextmenu for a long press, so the tiles time the finger themselves), and a held finger does not also pick the gradient;
   - the Shape studio's Twist slider did nothing past 180 divided by the number of points: its range now ends there. */
const cases = {};

cases['gradients on a phone: the hint says press and hold, and holding a tile opens its menu without picking it'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await h.settle(page);
  await page.evaluate(() => window.LEStudio.openPanel('background', { tab: 'gradients', sheet: 'full' }));
  await page.waitForSelector('.sxg-tile', { timeout: 20000 });
  const hint = await page.evaluate(() => [...document.querySelectorAll('.sxg-hint')].map((p) => p.textContent).join(' | '));
  h.assert(/Press and hold a gradient/.test(hint) && !/right-click/i.test(hint), 'the hint fits a phone: ' + hint);
  const before = await page.evaluate(() => JSON.stringify(window.LEStudio.scene.page ? window.LEStudio.scene.page().bg || null : null));
  /* a held finger, the way iPhone Safari reports it: touch events only, no contextmenu */
  const opened = await page.evaluate(async () => {
    const t = [...document.querySelectorAll('.sxg-tile')].filter((x) => { const r = x.getBoundingClientRect(); return r.top > 120 && r.bottom < innerHeight - 40; })[0];
    const r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const touch = (type) => { const p = new Touch({ identifier: 1, target: t, clientX: x, clientY: y }); t.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [p], changedTouches: [p] })); };
    touch('touchstart');
    await new Promise((res) => setTimeout(res, 750));
    const menu = [...document.querySelectorAll('[role="menu"], .pk-menu, .pk-popover')].filter((m) => m.offsetParent || m.getClientRects().length).map((m) => m.textContent).join(' ');
    touch('touchend'); t.click();   /* the click the browser sends when the finger lifts */
    return menu;
  });
  h.assert(/Add as a shape/.test(opened), 'holding a tile opens its menu: ' + opened.slice(0, 120));
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => JSON.stringify(window.LEStudio.scene.page ? window.LEStudio.scene.page().bg || null : null));
  h.assert.equal(after, before, 'the held finger did not also set the background');
  /* a short tap still picks; a finger that moves (a scroll) opens nothing */
  const moved = await page.evaluate(async () => {
    document.querySelectorAll('.pk-popover, [role="menu"]').forEach((m) => m.remove());
    const t = document.querySelectorAll('.sxg-tile')[1], r = t.getBoundingClientRect();
    const touch = (type, dy) => { const p = new Touch({ identifier: 2, target: t, clientX: r.left + 20, clientY: r.top + 20 + dy }); t.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [p], changedTouches: [p] })); };
    touch('touchstart', 0); touch('touchmove', 30);
    await new Promise((res) => setTimeout(res, 750));
    touch('touchend', 30);
    return [...document.querySelectorAll('[role="menu"]')].filter((m) => m.getClientRects().length && /Add as a shape/.test(m.textContent)).length;
  });
  h.assert.equal(moved, 0, 'a scrolling finger opens no menu');
  h.assert.noErrors(page, [/status of 404/]);
  await page.context().close();
};

cases['gradients on a desktop keep the right-click hint'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.settle(page);
  await page.evaluate(() => window.LEStudio.openPanel('background', { tab: 'gradients' }));
  await page.waitForSelector('.sxg-hint', { timeout: 20000 });
  h.assert(/Right-click a gradient/.test(await page.textContent('.sxg-hint')), 'right-click on a desktop');
  await page.context().close();
};

cases['Shape studio: the Twist slider changes the shape all the way to both ends, whatever the number of points'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=shape-studio', 'desktop');
  page.setDefaultTimeout(20000);
  await page.waitForFunction(() => document.querySelector('.sxsl-host') && document.querySelector('.sxsl-host').getAttribute('data-state') === 'ready');
  /* a star: pick the preset that has a twist */
  await page.locator('.ss-lib .ss-pick', { hasText: 'Pinwheel' }).first().click();
  await page.waitForSelector('#sp-twist');
  const art = () => page.evaluate(() => { const s = document.querySelector('.sxsl-card .sx-lab-stage svg, .sxsl-card .sx-lab-stage img'); return s ? (s.outerHTML.length > 300 ? s.outerHTML : s.src || s.outerHTML) : ''; });
  const set = (id, v) => page.evaluate(([i, x]) => { const r = document.getElementById(i); r.value = x; r.dispatchEvent(new Event('input', { bubbles: true })); return +r.value; }, [id, v]);
  for (const n of [5, 12, 24]) {
    await set('sp-points', n);
    const lim = await page.evaluate(() => { const r = document.getElementById('sp-twist'); return [+r.min, +r.max]; });
    h.assert.equal(lim[1], Math.min(40, Math.floor(180 / n)), n + ' points: Twist ends where it stops doing anything');
    h.assert.equal(lim[0], -lim[1], 'both ways');
    await set('sp-twist', lim[1]); await page.waitForTimeout(120);
    const atMax = await art();
    await set('sp-twist', lim[1] - 1); await page.waitForTimeout(120);
    const below = await art();
    h.assert(atMax && below && atMax !== below, n + ' points: the last step of Twist still changes the shape');
    const fill = await page.evaluate(() => { const r = document.getElementById('sp-twist'); return [r.style.getPropertyValue('--p') || r.style.getPropertyValue('--t'), (+r.value - +r.min) / (+r.max - +r.min)]; });
    h.assert(fill[0], 'the fill follows: ' + JSON.stringify(fill));
  }
  /* fewer points after a wide twist: the value stays; more points: it is brought inside the range */
  await set('sp-points', 5); await set('sp-twist', 30); await set('sp-points', 12);
  h.assert.equal(await page.evaluate(() => +document.getElementById('sp-twist').value), 15, 'Twist follows the range when points are added');
  h.assert.noErrors(page, [/status of 404/]);
  await page.context().close();
};

module.exports = cases;
