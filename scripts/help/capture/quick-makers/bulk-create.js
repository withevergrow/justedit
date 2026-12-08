/* Fill from a list: a ready template, a pasted list, Match, Check, Preview, Create as pages. */
'use strict';
const B = require('./_bulk');

module.exports = {
  kind: 'clip',
  posterAt: 0.97,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await p.waitForTimeout(1200);
    await p.evaluate(() => LE.modules.needAll(['fields', 'bulk']).catch(() => {}));
    await p.mouse.move(640, 700);
    await t.pause(1000);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(1200);
    const row = p.locator('.sxm-app').filter({ hasText: 'Fill from a list' }).first();
    await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.tap(row, 14);
    await t.pause(1500);
    await t.tap(p.locator('.vx-tpl', { hasText: 'Name badge' }), 14);
    await p.waitForSelector('#sx-panel-body .vx-go', { timeout: 30000 });
    await t.pause(1800);
    await t.tap(p.locator('#sx-panel-body .vx-go'), 14);
    await p.waitForSelector('#sx-panel-body textarea.vx-paste', { timeout: 30000 });
    await t.pause(900);
    await t.tap(B.body(p).locator('textarea.vx-paste:visible').first(), 12);
    await B.paste(p, B.CSV);
    await t.pause(600);
    await B.next(p, t, /which column/, 500);
    await B.next(p, t, /check/, 400);
    await B.next(p, t, /preview/, 1000);
    await B.next(p, t, /create/, 600);
    await t.tap(B.body(p).locator('button:visible:has-text("Add as pages")').first(), 12);
    await t.pause(500);
    await B.next(p, t, /Create 4/, 10);
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.S.project.pages.length >= 5, null, { timeout: 40000 });
    await t.pause(500);
    await t.tap(p.locator('.sx-tb[data-cmd="pagesPanel"]:visible').first(), 16);
    await t.pause(3200);
    t.mark('end');
  }
};
