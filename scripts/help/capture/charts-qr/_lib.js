/* Helpers shared by the charts-qr captures. */
'use strict';
module.exports = {
  /* A blank design of a size, panel closed, zoomed to fit. */
  async blank(p, t, size) {
    await t.studio('/studio/?new=' + (size || '1600x1000'));
    await p.waitForTimeout(1200);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await p.waitForTimeout(500);
  },
  /* Waits until the panel has finished loading its on-demand parts. */
  async ready(p, t) {
    await p.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
    await t.pause(500);
  },
  /* Scrolls the open panel so that an element sits `gap` px below the panel's top. */
  async reveal(p, target, gap) {
    const loc = typeof target === 'string' ? p.locator(target).first() : target;
    await loc.evaluate((el, g) => {
      const body = document.getElementById('sx-panel-body');
      const r = el.getBoundingClientRect(), b = body.getBoundingClientRect();
      body.scrollTop += r.top - b.top - (g == null ? 60 : g);
    }, gap);
    await p.waitForTimeout(400);
  },
  scrollPanel(p, y) { return p.evaluate((yy) => { document.getElementById('sx-panel-body').scrollTop = yy; }, y); },
  /* Apps, then one tile, the way a person does it. */
  async app(p, t, tileText) {
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await p.waitForSelector('.sxm-app');
    await t.pause(1200);
    for (let i = 0; i < 5; i++) {
      try {
        const tile = p.locator('.sxm-app').filter({ hasText: tileText }).first();
        await tile.evaluate((e) => e.scrollIntoView({ block: 'center' })); await t.pause(500);
        await t.tap(tile, 14);
        break;
      } catch (e) { if (i === 4) throw e; await t.pause(800); }
    }
    await t.pause(900);
  },
  async chartPanel(p, t) {
    await p.evaluate(() => window.LEStudio.openPanel('chart'));
    await p.waitForSelector('.cx-drop');
    await t.pause(900);
  },
  async chooseFile(p, t, file, btnText) {
    const btn = p.locator('#sx-panel-body :is(button,label):visible', { hasText: btnText || 'Choose a file' }).first();
    await t.to(btn, 16); await t.pause(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles(file);
  },
  /* The sales file read in, its one bad cell fixed, and the first suggestion put on the page. */
  async salesChart(p, t, o) {
    o = o || {};
    await p.evaluate(() => window.LEStudio.openPanel('chart'));
    await p.waitForSelector('.cx-drop');
    await p.setInputFiles('.cx-drop input[type=file]', t.sample.file('tests/fixtures/chart-sales.csv'));
    await p.waitForSelector('.cx-list .cx-card');
    await p.waitForFunction(() => document.querySelectorAll('.cx-list .cx-thumb canvas').length >= 3);
    await t.pause(500);
    await p.click('.cx-bad .cx-fix');
    await p.waitForSelector('.cx-table .cx-cell.is-bad');
    await p.fill('.cx-cell.is-bad', '1,500');
    await p.click('.cx-actions [data-a="done"]');
    await p.waitForSelector('.cx-list .cx-card');
    await p.click('.cx-list .cx-card >> nth=' + (o.card || 0));
    await p.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.chart));
    await t.pause(900);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(900);
    await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
  },
  /* Waits for the element, then moves to it and clicks; tries again if the page redrew in between. */
  async tap(p, t, loc, steps) {
    for (let i = 0; i < 5; i++) {
      try { await loc.waitFor({ state: 'visible', timeout: 5000 }); await t.tap(loc, steps || 14); return; } catch (e) { if (i === 4) throw e; await t.pause(700); }
    }
  },
  /* A photo design with a title and a line under it, so there is something to animate. */
  async animDesign(p, t) {
    await t.studio('/studio/');
    await t.fromPhoto('/assets/photos/collage/travel-07.jpg');
    await p.evaluate(() => {
      const c = window.LEStudio, s = c.scene;
      const a = s.add({ type: 'text', text: 'Summer sale', x: 40, y: 120, w: 560, h: 90, size: 72, color: '#ffffff', align: 'center', bold: true });
      const b = s.add({ type: 'text', text: 'Saturday, 10 am to 4 pm', x: 120, y: 230, w: 400, h: 50, size: 30, color: '#ffffff', align: 'center' });
      s.select([]); c.cmd('fit');
    });
    await t.pause(900);
  },
  hideToasts(p) { return p.addStyleTag({ content: '.sx-toast{display:none!important}' }); },
  deselect(p) { return p.evaluate(() => window.LEStudio.scene.select([])); }
};
