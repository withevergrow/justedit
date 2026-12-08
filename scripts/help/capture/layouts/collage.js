/* Collage maker: Apps, Collage, add four photos from this device, make the collage, pick a layout, swap two photos by
   dragging, and round the corners with the slider. */
'use strict';
const C = require('./_collage.js');

const cells = (p) => p.evaluate(() => {
  const c = window.LEStudio, m = window.LEStudioCollage.meta(c);
  return m.order.map((sid) => { const l = c.scene.layers().find((x) => x.slot && x.slot.id === sid); const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
});
const firstSrc = (p) => p.evaluate(() => { const c = window.LEStudio, m = window.LEStudioCollage.meta(c); return c.scene.layers().find((x) => x.slot && x.slot.id === m.order[0]).src; });

module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio('/studio/?new=1080x1080');
    await p.waitForTimeout(1200);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    /* Warm the collage module so the panel opens at once. */
    await p.evaluate(() => LE.modules.needAll(['collage']));
    await p.mouse.move(640, 700);
    await t.pause(1000);
    t.mark('start');
    await t.pause(500);
    await t.tap(p.locator('.sx-rail-btn', { hasText: 'Apps' }), 16);
    await t.pause(700);
    await t.tap(p.locator('.sxm-app').filter({ hasText: 'Collage' }).first(), 14);
    await p.waitForSelector('.sx-cl-sources');
    await t.pause(900);
    await C.pickPhotos(p, t, C.PHOTOS, { move: true });
    await t.pause(500);
    await C.make(p, t, { move: true });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(700);
    /* Swap: drag the first photo onto the last. */
    const at = await cells(p);
    const before = await firstSrc(p);
    const A = { x: at[0].x - 40, y: at[0].y - 50 }, B = { x: at[3].x + 40, y: at[3].y - 40 };
    await t.to(A, 14);
    await t.pause(250);
    await p.mouse.down();
    await p.mouse.move(B.x, B.y, { steps: 26 });
    await t.pause(250);
    await p.mouse.up();
    await t.pause(500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    if ((await firstSrc(p)) === before) throw new Error('collage: swap failed');
    await t.pause(500);
    /* Corner radius. */
    await p.evaluate(() => window.LEStudio.openPanel('apps', { app: 'collage' }));
    await t.pause(800);
    await p.mouse.move(250, 560, { steps: 10 });
    await C.reveal(p, '.sx-slider:has(input[aria-label="Corner radius"])', 200);
    const radius = p.locator('#sx-panel-body input[aria-label="Corner radius"]:visible').first();
    await t.slide(radius, 60, 26);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1180, 740, { steps: 12 });
    await t.pause(900);
    t.mark('end');
  }
};
