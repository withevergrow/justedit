/* Fill from a list: Apps, ready templates, the fields, and the steps of Create many. */
'use strict';
const B = require('./_bulk');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await t.pause(1500);
    await t.panel('apps');
    await t.pause(1500);
    const row = p.locator('.sxm-app').filter({ hasText: 'Fill from a list' }).first();
    await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('bulk-apps', { ring: row });
    await row.click();
    await t.pause(1500);
    await t.shot('bulk-templates', { ring: ['.vx-tpl:has-text("Name badge")'] });
    await p.locator('.vx-tpl', { hasText: 'Name badge' }).click();
    await p.waitForSelector('#sx-panel-body .vx-go', { timeout: 30000 });
    await t.pause(2000);
    await p.mouse.move(700, 760);
    await t.shot('bulk-fields', { ring: ['#sx-panel-body .vx-go'], ringPad: 4 });
    await B.goCreateMany(p, t);
    await p.mouse.move(700, 760);
    await t.shot('bulk-list-start', { ring: ['#sx-panel-body .vx-lead', 'button:has-text("Try the example list")'] });
    await B.paste(p, B.CSV);
    await t.shot('bulk-list', { ring: ['textarea.vx-paste', '.vx-next'], ringPad: 4 });
    await B.next(p, null, /which column/);
    await t.shot('bulk-match', { ring: ['.vx-map-row:first-child select', '.vx-next'], ringPad: 4 });
    await B.next(p, null, /check/);
    await t.shot('bulk-check', { ring: '.vx-next', ringPad: 4 });
    await B.next(p, null, /preview/, 1200);
    await p.mouse.move(700, 760);
    await t.shot('bulk-preview', { ring: ['.vx-next'], ringPad: 4 });
    await B.next(p, null, /create/);
    await t.shot('bulk-create', { ring: ['.vx-kinds', '.vx-next'], ringPad: 4 });
    await B.body(p).locator('button:visible:has-text("Add as pages")').first().click();
    await t.pause(500);
    await t.shot('bulk-pages-option', { ring: ['.vx-kinds', '.vx-next'], ringPad: 4 });
    await B.next(p, null, /Create 4/, 10);
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.S.project.pages.length >= 5, null, { timeout: 40000 });
    await t.pause(1200);
    await p.locator('.sx-tb[data-cmd="pagesPanel"]:visible').first().click();
    await t.pause(1500);
    await t.shot('bulk-pages-made');
  }
};
