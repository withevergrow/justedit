/* Download pictures: file types and their options, size, pages, the extra rows, the Video tab and the print shop file. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    const body = '#sx-panel-body';
    const seg = (name) => p.locator(body + ' .sx-seg button', { hasText: new RegExp('^' + name + '$') }).first();
    await t.tap(p.locator('#sx-head [data-cmd=export]'), 10);
    await p.mouse.move(760, 420);
    await t.pause(1200);
    await t.shot('dl-open', { ring: body + ' .sx-seg', ringPad: 4 });
    await t.shot('dl-tabs', { clip: { x: 76, y: 100, width: 344, height: 60 }, ring: body + ' [role=tablist], ' + body + ' .sxe-tabs', ringPad: 2 });
    await t.shot('dl-size', { el: body + ' .sxe-scales', pad: 40, ring: body + ' .sxe-scales', ringPad: 4 });

    await seg('JPG').click(); await p.mouse.move(760, 420); await t.pause(700);
    await t.shot('dl-jpg', { ring: body + ' input[type=range]', ringPad: 10 });

    await seg('WebP').click(); await p.mouse.move(760, 420); await t.pause(500);
    await t.shot('dl-webp');

    await seg('PNG').click(); await t.pause(500);
    await p.locator(body).getByText('More options', { exact: true }).first().click().catch(() => {}); await t.pause(500);
    const toggle = p.locator(body + ' [role=switch], ' + body + ' .sx-toggle').first();
    await toggle.click(); await p.mouse.move(760, 420); await t.pause(700);
    await t.shot('dl-transparent', { ring: toggle, ringPad: 8 });
    await toggle.click(); await t.pause(300);

    await seg('PDF').click(); await p.mouse.move(760, 420); await t.pause(700);
    await t.shot('dl-pdf');
    await seg('PNG').click(); await t.pause(500);

    /* The rows under the buttons. */
    await p.locator(body + ' .sxe-rows').scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.shot('dl-rows', { ring: body + ' .sxe-rows', ringPad: 4 });
    await p.locator(body).evaluate((e) => { e.scrollTop = 0; });

    /* Video and GIF. */
    await p.evaluate(() => window.LEStudio.openPanel('export', { tab: 'motion' }));
    await p.mouse.move(760, 420); await t.pause(2500);
    await t.shot('dl-video');
    await p.evaluate(() => window.LEStudio.openPanel('export', { tab: 'sizes' }));
    await p.mouse.move(760, 420); await t.pause(2500);
    await p.evaluate(() => window.LEStudio.openPanel('export', { tab: 'slides' }));
    await t.pause(1000);
    await p.evaluate(() => window.LEStudio.openPanel('export', { tab: 'replay' }));
    await t.pause(1000);
    /* Several pages. */
    await p.evaluate(() => { const s = window.LEStudio.pages; s.add(); s.add(); });
    await t.pause(900);
    await p.evaluate(() => window.LEStudio.openPanel('export'));
    await p.mouse.move(760, 420); await t.pause(900);
    const pg = p.locator(body + ' [data-le-help="export.pages"]').first();
    await pg.scrollIntoViewIfNeeded();
    await t.shot('dl-pages', { ring: pg, ringPad: 6 });
  }
};
