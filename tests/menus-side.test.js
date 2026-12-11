/* The studio's menus as the owner meets them: words being typed, a small phone, a phone on its side (December 2026). */
'use strict';
const mc = require('./lib/studio-menu-crawl');
const cases = {};
const SIZES = { side: { width: 844, height: 340 }, safari: { width: 390, height: 664 }, se: { width: 375, height: 667 } };

async function studio(browser, base, h, size) {
  const ctx = await browser.newContext({ viewport: SIZES[size], isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) {} });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(base + '/studio/');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.useSample);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
  await page.waitForTimeout(600);
  await page.evaluate(mc.install);
  return page;
}

cases['phone: while words are typed, the first tap on Font opens the fonts, on Colour the colours, and on Size the number'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'safari');
  await page.evaluate(() => window.LEStudio.addText({ text: 'Hello there' }));
  await page.waitForTimeout(500);
  const edit = async () => {
    await page.evaluate(() => { const C = window.LEStudio; C.closePop(); if (C.S.panel) C.closePanel(); const l = C.scene.layers().slice(-1)[0]; C.scene.select([l.id]); C.startTextEdit(l.id); });
    await page.waitForFunction(() => window.LEStudio.S.editing);
    await page.waitForTimeout(700);
  };
  await edit();
  await page.locator('#sx-tool [data-cmd="bold"]').tap();
  h.assert(await page.evaluate(() => window.LEStudio.S.editing), 'Bold goes on typing');
  await page.locator('#sx-tool .sx-tb-font').tap();
  await page.waitForFunction(() => window.LEStudio.S.panel === 'fonts', null, { timeout: 4000 });
  h.assert(!(await page.evaluate(() => window.LEStudio.S.editing)), 'the typing has ended');
  await edit();
  await page.locator('#sx-tool .sx-tb-swatch').first().tap();
  await page.waitForFunction(() => !document.getElementById('sx-pop').hidden, null, { timeout: 4000 });
  await page.waitForTimeout(1300);
  const m = await page.evaluate(() => { const C = window.LEStudio, r = C.scene.screenRect(C.scene.selection()[0]); return { words: r.bottom, sheet: document.getElementById('sx-pop').getBoundingClientRect().top }; });
  h.assert(m.words <= m.sheet, 'the words being coloured show above the colours: ' + JSON.stringify(m));
  await edit();
  await page.locator('#sx-fsize').tap();
  await page.waitForTimeout(300);
  h.assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'sx-fsize', 'the size can be typed');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['phone: Crop from the search opens the crop alone; "Restored your last design" goes with the next tap'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'safari');
  await page.evaluate(() => window.LEStudio.openTool('crop'));
  await page.waitForTimeout(600);
  const s = await page.evaluate(() => ({ tool: window.LEStudio.scene.tool(), panel: window.LEStudio.S.panel }));
  h.assert(s.tool === 'crop' && !s.panel, 'crop, with no sheet over the picture: ' + JSON.stringify(s));
  await page.evaluate(() => { const C = window.LEStudio; C.scene.setTool('select'); C.toast('Restored your last design', { action: { label: 'Start new', fn: function () {} }, passing: true }); });
  await page.waitForTimeout(300);
  await page.locator('#sx-tabs [data-panel-btn="text"]').tap();
  await page.waitForTimeout(500);
  h.assert(await page.evaluate(() => document.getElementById('sx-toast').hidden), 'the message is gone');
  await page.context().close();
};

cases['390x664 (an iPhone in Safari): a half sheet shows its list, and the canvas keeps 40 %'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'safari');
  for (const id of ['elements', 'text', 'edit']) {
    await h.openPanel(page, id);
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const b = document.getElementById('sx-panel-body').getBoundingClientRect(), t = document.getElementById('sx-tabs').getBoundingClientRect(), s = document.getElementById('sx-stage').getBoundingClientRect(); return { list: Math.min(b.bottom, t.top) - b.top, stage: s.height }; });
    h.assert(r.list >= 130 && r.stage >= 664 * 0.4 - 1, id + ': ' + JSON.stringify(r));
  }
  await page.context().close();
};

cases['844x340 (a phone on its side): no field under 16 px, dialogs start at their top and fit, the canvas shows beside a panel'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'side');
  for (const id of ['elements', 'design', 'background', 'export', 'fonts']) {
    await h.openPanel(page, id);
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => {
      const small = [].filter.call(document.querySelectorAll('#sx-panel input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color]), #sx-panel select, #sx-panel textarea'), (f) => f.getClientRects().length && parseFloat(getComputedStyle(f).fontSize) < 16).length;
      const s = document.getElementById('sx-stage').getBoundingClientRect(), p = document.getElementById('sx-panel').getBoundingClientRect();
      const clear = Math.min(s.right, innerWidth) - Math.max(s.left, p.right);
      return { small, clear, h: s.height, body: document.getElementById('sx-panel-body').clientHeight };
    });
    h.assert(!m.small && m.clear >= 300 && m.h >= 180, id + ': ' + JSON.stringify(m));
  }
  await page.evaluate(() => { const b = document.createElement('div'); b.innerHTML = '<div style="height:600px">Long</div><button type="button">Last</button>'; window.LEStudio.openModal('Long', b); });
  await page.waitForTimeout(500);
  const d = await page.evaluate(() => { const c = document.querySelector('.sx-modal-card'), r = c.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, scroll: c.scrollTop, focus: c.contains(document.activeElement) }; });
  h.assert(d.top >= 0 && d.bottom <= 340 && d.scroll === 0 && d.focus, 'the dialog fits and starts at its top: ' + JSON.stringify(d));
  await page.context().close();
};

cases['667x331 (an iPhone SE on its side): a half sheet shows a few rows'] = async ({ browser, base, h }) => {
  SIZES.seSide = { width: 667, height: 331 };
  const page = await studio(browser, base, h, 'seSide');
  await h.openPanel(page, 'elements');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const b = document.getElementById('sx-panel-body').getBoundingClientRect(), t = document.getElementById('sx-tabs').getBoundingClientRect(); return { list: Math.min(b.bottom, t.top) - b.top, tabs: t.height }; });
  h.assert(r.list >= 80 && r.tabs <= 50, JSON.stringify(r));
  await page.context().close();
};

cases['375x667: the preview of a free photo shows its details, and a maker shows its fields'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'se');
  await h.openPanel(page, 'photos');
  await page.locator('#sx-panel-body button', { hasText: 'Nature' }).first().tap();
  await page.locator('.ph-more').first().tap();
  await page.locator('button:visible', { hasText: 'Preview and quick edit' }).first().tap();
  await page.waitForSelector('.lsg-lb.is-on');
  await page.waitForTimeout(500);
  const hgt = await page.evaluate(() => document.querySelector('.lsg-lb-scroll').clientHeight);
  h.assert(hgt >= 130, 'the details have ' + hgt + ' px');
  await page.goto(base + '/studio/?make=quote');
  await page.waitForSelector('.mk-sheet .mk-preview');
  await page.waitForTimeout(800);
  const f = await page.evaluate(() => document.querySelector('.mk-foot').getBoundingClientRect().top - document.querySelector('.mk-preview').getBoundingClientRect().bottom);
  h.assert(f >= 280, 'the fields have ' + f + ' px');
  await page.context().close();
};

cases['iPhone keyboard: a small dialog and the colours end where the keyboard starts, with the field in sight'] = async ({ browser, base, h }) => {
  const c = new mc.Crawler({ engine: 'chromium', size: '390x664', base });   /* it plays the keyboard by visualViewport, as Safari does */
  await c.open(browser);
  const page = c.page;
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForTimeout(1200);
  const seen = async (open, field, box) => {
    await page.evaluate(open);
    await page.waitForTimeout(900);
    await page.locator(field).first().tap();
    await page.evaluate(() => window.__kb(300));
    await page.waitForTimeout(400);
    const r = await page.evaluate(([f, b]) => { const q = document.querySelector(f).getBoundingClientRect(), w = document.querySelector(b).getBoundingClientRect(); return { top: q.top, bottom: q.bottom, box: w.bottom, room: window.visualViewport.height }; }, [field, box]);
    h.assert(r.top >= 0 && r.bottom <= r.room && r.box <= r.room + 1, field + ': ' + JSON.stringify(r));
    await page.evaluate(() => { document.activeElement.blur(); window.__kb(0); window.LEStudio.closePop(); window.LEStudio.closeModal(); });
    await page.waitForTimeout(300);
    h.assert(!(await page.evaluate(() => document.documentElement.classList.contains('sx-kb'))), 'the keyboard gone, nothing is left of it');
  };
  await seen("LEStudio.openModal('Rename', '<label>Name<input class=\"sx-input\"></label><button class=\"btn\">Rename</button>')", '.sx-modal input', '.sx-modal-card');
  await seen("LEStudio.colorPop(document.querySelector('#sx-tool button'), { value: '#336699', title: 'Colour', onChange: function () {} })", '#sx-pop .sx-hex', '#sx-pop');
  await c.ctx.close();
};

cases['390x664 recipe studio: the card that opens a photo keeps its whole button'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'phone');
  await page.setViewportSize({ width: 390, height: 664 });
  await page.waitForSelector('.rx-dropzone .btn');
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => { const z = document.querySelector('.rx-dropzone').getBoundingClientRect(), b = document.querySelector('.rx-dropzone .btn').getBoundingClientRect(); return { zone: z.bottom, btn: b.bottom, h: b.height }; });
  h.assert(r.h >= 40 && r.btn <= r.zone, JSON.stringify(r));
  await page.context().close();
};

cases['phone: a pull down on the title row of the colours lowers them (it sent them to the full screen)'] = async ({ browser, base, h }) => {
  const c = new mc.Crawler({ engine: 'chromium', size: '390x664', base });
  await c.open(browser);
  const page = c.page;
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.LEStudio.colorPop(document.querySelector('#sx-tool button'), { value: '#336699', title: 'Colour', onChange: function () {} }));
  await page.waitForTimeout(900);
  const r0 = await page.evaluate(() => document.querySelector('#sx-pop .sx-pop-head').getBoundingClientRect().top + 20);
  await c.swipe({ x: 120, y: r0 }, 120, { steps: 5, pace: 10, rest: 600 });
  const a = await page.evaluate(() => { const p = document.getElementById('sx-pop'); return { open: !p.hidden, top: Math.round(p.getBoundingClientRect().top) }; });
  h.assert(!a.open || a.top > r0, 'lower or closed, never up: ' + JSON.stringify(a) + ' from ' + r0);
  await c.ctx.close();
};

cases['phone: Blurry blobs closed and opened again starts at its top; a popover too, wherever the last one was left'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'safari');
  await h.openPanel(page, 'blobs');
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 400; });
  await page.waitForTimeout(200);
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(600);
  await h.openPanel(page, 'blobs');
  await page.waitForTimeout(900);
  h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop), 0, 'Blurry blobs starts at its top');
  await page.evaluate(() => { const C = window.LEStudio; C.closePanel(); C.colorPop(document.querySelector('#sx-tool button'), { value: '#336699', title: 'Colour', onChange: function () {} }); document.getElementById('sx-pop').scrollTop = 200; C.colorPop(document.querySelector('#sx-tool button'), { value: '#336699', title: 'Colour', onChange: function () {} }); });
  h.assert.equal(await page.evaluate(() => document.getElementById('sx-pop').scrollTop), 0, 'a popover starts at its top');
  await page.context().close();
};

module.exports = cases;
