/* The studio's menus on a phone, by finger (the short version of tests/qa/studio-menu-crawl.js; the checks are in
   tests/lib/studio-menu-crawl.js). Real touches through Chromium's touch input, so a list that only a script can scroll fails here. */
'use strict';
const mc = require('./lib/studio-menu-crawl');
const touch = require('./lib/touch');
const cases = {};

async function phone(browser, base, h, size) {
  const page = await h.studioWithSample(browser, base, size || 'phone');
  await page.evaluate(mc.install);
  const f = await touch.real(page), g = touch.gestures(page, f);
  return { page, g };
}
const body = (page) => page.evaluate(() => { const b = document.getElementById('sx-panel-body'); return { top: Math.round(b.scrollTop), max: b.scrollHeight - b.clientHeight, sheet: window.LEStudio.S.sheet, h: Math.round(document.getElementById('sx-panel').getBoundingClientRect().height) }; });

cases['phone: Adjust, Filters and Looks open at half by their old names too, before and after their file has arrived'] = async ({ browser, base, h }) => {
  const { page } = await phone(browser, base, h);
  for (const id of ['recipes', 'filters', 'adjust', 'recipes']) {
    await page.evaluate((id) => window.LEStudio.openPanel(id), id);
    await page.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 });
    await page.waitForTimeout(700);
    const m = await page.evaluate(() => window.__mc.measure());
    h.assert(m && m.scroll && m.scroll.vis.h >= 200, id + ' shows its list, not a strip: ' + JSON.stringify(m && m.scroll));
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.sheet), 'half', id + ' opens at half');
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(500);
  }
  await page.context().close();
};

cases['phone: a scroll that starts on a slider scrolls the list and leaves the slider alone; a sideways drag moves it'] = async ({ browser, base, h }) => {
  const { page, g } = await phone(browser, base, h);
  await h.openPanel(page, 'photo', { tab: 'adjust' });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const i = document.querySelector('#sx-panel-body input[type=range]'); const q = i.getBoundingClientRect(); return { x: q.left + q.width * 0.25, y: q.top + q.height / 2, ta: getComputedStyle(i).touchAction }; });
  h.assert(/pan-y/.test(r.ta), 'a slider takes sideways drags only: touch-action ' + r.ta);
  const vals = () => page.evaluate(() => [].map.call(document.querySelectorAll('#sx-panel-body input[type=range]'), (i) => i.value).join(','));
  const v0 = await vals();
  await g.drag({ x: r.x, y: r.y }, { x: r.x + 4, y: r.y - 180 }, { steps: 6, pace: 10, rest: 500 });
  const a = await body(page);
  h.assert(a.top > 40 || a.h > 500, 'the list scrolled (or the sheet rose) under a finger that came down on a slider: ' + JSON.stringify(a));
  h.assert.equal(await vals(), v0, 'and no slider moved');
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });
  const r2 = await page.evaluate(() => { const i = document.querySelector('#sx-panel-body input[type=range]'); const q = i.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
  await g.drag(r2, { x: r2.x + 80, y: r2.y + 5 }, { steps: 8, pace: 12, rest: 300 });
  h.assert((await vals()) !== v0, 'a sideways drag on the slider moves it');
  await page.context().close();
};

cases['phone: a slow pull of 140 px on the content lifts the half sheet to full; the list then scrolls to its end and back'] = async ({ browser, base, h }) => {
  const { page, g } = await phone(browser, base, h);
  await h.openPanel(page, 'text');
  await page.waitForTimeout(400);
  const p = await page.evaluate(() => { const b = document.getElementById('sx-panel-body').getBoundingClientRect(); return { x: 30, y: Math.round(b.top + b.height * 0.5) }; });
  await g.drag(p, { x: p.x, y: p.y - 150 }, { steps: 10, pace: 60, rest: 700 });   /* slow: no flick */
  let s = await body(page);
  h.assert.equal(s.sheet, 'full', 'a pull of a thumb\'s reach is meant: ' + JSON.stringify(s));
  for (let i = 0; i < 4; i++) await g.drag({ x: 195, y: 600 }, { x: 195, y: 250 }, { steps: 5, pace: 10, rest: 250 });
  s = await body(page);
  h.assert(s.top > 300, 'at full the list scrolls under the finger: ' + JSON.stringify(s));
  h.assert.equal(await page.evaluate(() => window.scrollY + document.body.scrollTop + Math.round(document.getElementById('sx').getBoundingClientRect().top)), 0, 'the page behind did not move');
  await page.context().close();
};

cases['phone: a panel opened again, or from its tab after another, starts at the top (Elements too); Back to it keeps its place'] = async ({ browser, base, h }) => {
  const { page } = await phone(browser, base, h);
  for (const id of ['elements', 'text', 'templates']) {
    await h.openPanel(page, id);
    await page.evaluate(() => { window.LEStudio.sheet('full'); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 600; });
    await page.waitForTimeout(200);
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(700);
    await h.openPanel(page, id);
    await page.waitForTimeout(500);
    h.assert((await body(page)).top <= 2, id + ' closed and opened again starts at its top: ' + JSON.stringify(await body(page)));
    await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 500; });
    await page.waitForTimeout(150);
    await h.openPanel(page, 'more');
    await h.openPanel(page, id);
    await page.waitForTimeout(500);
    h.assert((await body(page)).top <= 2, id + ' opened from another panel starts at its top: ' + JSON.stringify(await body(page)));
  }
  await page.context().close();
};

cases['phone: no field of the studio has letters under 16 px (iOS zooms the page for those)'] = async ({ browser, base, h }) => {
  const { page } = await phone(browser, base, h);
  const bad = [];
  const look = async (what) => { await page.waitForTimeout(600); const m = await page.evaluate(() => window.__mc.measure()); if (m) m.faults.filter((x) => /under 16 px/.test(x)).forEach((x) => bad.push(what + ': ' + x)); };
  for (const [id, o] of [['photo', { tab: 'adjust' }], ['export', {}], ['fonts', {}], ['text', {}], ['elements', {}], ['design', { tab: 'sizes' }], ['background', {}], ['photos', {}]]) { await h.openPanel(page, id, o); await look(id); }
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.evaluate(() => window.LEStudio.cmd('yourDesigns'));
  await look('your designs');
  await page.evaluate(() => { window.LEStudio.closeModal(); window.LEStudio.closePanel(); });
  await page.waitForTimeout(700);
  await page.locator('#sx-head [data-cmd=fileMenu]').tap();
  await look('menu');
  await page.evaluate(() => window.LEStudio.closePop());
  await page.waitForTimeout(600);
  await page.locator('#sx-head .le-qs-btn').tap();
  await look('search');
  h.assert(!bad.length, bad.join(' | '));
  await page.context().close();
};

cases['phone: Close on a help dialog does not leave its short card over the panel'] = async ({ browser, base, h }) => {
  const { page } = await phone(browser, base, h);
  await h.openPanel(page, 'photo', { tab: 'adjust' });
  await page.waitForTimeout(500);
  await page.locator('#sx-panel-body .le-help-i').first().tap();
  await page.waitForSelector('.le-help-modal');
  await page.waitForTimeout(400);
  await page.locator('.le-help-modal button', { hasText: 'Close' }).first().tap();
  await page.waitForTimeout(900);
  const left = await page.evaluate(() => { const c = document.getElementById('le-help-card'); return !!document.querySelector('.le-help-modal') || !!(c && !c.hidden && c.getBoundingClientRect().height > 0); });
  h.assert(!left, 'nothing of the help is left on screen');
  await page.context().close();
};

cases['phone: Back closes what is open, one thing at a time, and then leaves as before'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'phone');
  await page.goto(base + '/studio/');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.useSample);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForTimeout(800);
  const st = () => page.evaluate(() => Object.assign(window.LEStudio.backLayer.state(), { panel: window.LEStudio.S.panel, pop: !document.getElementById('sx-pop').hidden, url: location.pathname }));
  const back = async () => { await page.evaluate(() => history.back()); await page.waitForTimeout(900); };
  await page.locator('#sx-tabs [data-panel-btn=more]').tap();
  await page.waitForTimeout(900);
  await page.locator('#sx-head [data-cmd=fileMenu]').tap();
  await page.waitForTimeout(1000);
  let s = await st();
  h.assert(s.panel === 'more' && s.pop && s.armed, 'a sheet and a menu are open: ' + JSON.stringify(s));
  await back();
  s = await st();
  h.assert(s.url === '/studio/' && !s.pop && s.panel === 'more', 'Back closes the menu and stays: ' + JSON.stringify(s));
  await back();
  s = await st();
  h.assert(s.url === '/studio/' && !s.panel && !s.open, 'Back closes the sheet and stays: ' + JSON.stringify(s));
  /* closed by its own button: the next Back leaves at once */
  await page.locator('#sx-tabs [data-panel-btn=text]').tap();
  await page.waitForTimeout(900);
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(2600);
  s = await st();
  h.assert(!s.armed && !s.open, 'the entry was taken back: ' + JSON.stringify(s));
  h.assert.equal(await page.evaluate(() => window.LEStudio.panels.check(true).length), 0, 'the page agrees with the state');
  await back();
  h.assert(/404\.html/.test(page.url()), 'and then Back leaves: ' + page.url());
  await page.context().close();
};

/* The crawl itself, on the first ways in: every surface is seen whole and on top, scrolls under a finger from nine points
   to its end, and closes each way with nothing left. */
cases['phone: the menus behind the tab bar pass the finger crawl (seen, scroll, type, close, reopen, turn)'] = async ({ browser, base, h }) => {
  const c = new mc.Crawler({ engine: 'chromium', size: '390x844', theme: 'light', base, depth: 1, level: 'full', max: 2, only: /data-panel-btn=(text|more)/ });
  await c.open(browser);
  await c.crawl(['photo']);
  const bad = c.results.filter((s) => s.faults.length).map((s) => s.key + ': ' + s.faults.join('; '));
  h.assert(c.results.length >= 2, 'the crawl found the panels: ' + c.results.length);
  h.assert(!bad.length, bad.join(' || '));
  await c.ctx.close();
};

module.exports = cases;
