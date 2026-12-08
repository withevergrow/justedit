/* SVG Shape Generator hero (svg-shape-generator/): a poster template is open in the Design Studio; the Shape studio opens
   from Elements › Shapes, a flower is picked, its petals and colours change, Add to design puts it on the poster, it is
   moved into the empty corner, and Download opens. One 960 x 600 cut, used on phones too (no phone crop). */
'use strict';
const { tap, slide, to } = require('./_util');

module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: null, limit: 420 * 1024,
  out: 'assets/media/shapes/clip-shape-poster', poster: 'assets/photos/shapes/clip-shape-poster.webp',
  about: 'Screen recording: a poster is open in the Design Studio; the shape studio opens, a flower shape is picked, its petals and colours are changed, it is added to the poster, and the poster is downloaded.',
  async run(p, base, mark) {
    await p.goto(base + '/studio/?tool=templates&q=Squircle+app+launch', { waitUntil: 'networkidle' });
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="shp-squircle-launch"]');
    await card.waitFor({ timeout: 30000 });
    await p.waitForTimeout(600);
    await card.click();
    await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    /* Elements › Shapes, with the Shapes from maths row on top, open before the clip starts. */
    await p.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'shapes' }));
    const lead = p.locator('.pk-shelf', { hasText: 'Shapes from maths' }).locator('.el-item').first();
    await lead.waitFor({ timeout: 20000 });
    await p.mouse.move(1100, 640);
    await p.waitForTimeout(1400);
    mark('start');
    await p.waitForTimeout(500);
    await tap(p, lead, 18);
    await p.waitForFunction(() => document.querySelector('.sxsl-host') && document.querySelector('.sxsl-host').getAttribute('data-state') === 'ready', null, { timeout: 20000 });
    await p.waitForTimeout(700);
    /* Pick a style: Flowers and petals. */
    await tap(p, p.locator('.sxsl-host #ss-fam-open'), 14);
    await p.waitForTimeout(500);
    const fam = p.locator('.sxsl-host .ss-fam[data-f="flower"]');
    await fam.scrollIntoViewIfNeeded();
    await tap(p, fam, 16);
    await p.waitForTimeout(800);
    /* Tweak it: more petals, then a warmer palette. */
    const petals = p.locator('.sxsl-host #sp-petals');
    await petals.scrollIntoViewIfNeeded();
    await slide(p, petals, 12, 28);
    await p.waitForTimeout(600);
    const style = p.locator('.sxsl-host .sx-lab-tabs [data-tab="settings"]');
    if (await style.isVisible().catch(() => false)) { await tap(p, style, 12); await p.waitForTimeout(300); }
    const pal = p.locator('.sxsl-host #ss-pals button[data-v="sorbet"]');
    await pal.scrollIntoViewIfNeeded();
    await tap(p, pal, 14);
    await p.waitForTimeout(900);
    /* Add to design: the flower lands on the poster. */
    await tap(p, p.locator('#ss-studio'), 16);
    await p.waitForFunction(() => document.getElementById('sx-modal').hidden, null, { timeout: 10000 });
    await p.evaluate(() => window.LEStudio.closePanel && window.LEStudio.closePanel());
    await p.waitForTimeout(800);
    /* Make it smaller and move it into the empty corner, with the pointer riding along on the shape. */
    const plan = await p.evaluate(() => {
      const St = window.LEStudio, L = St.scene.layers().filter((l) => /^shapegen:/.test(l.assetId || '')).pop();
      const r = St.E.sceneEl.getBoundingClientRect(), v = St.S.view;
      return { id: L.id, x: L.x, y: L.y, w: L.w, h: L.h, ox: r.left + v.panX, oy: r.top + v.panY, z: v.zoom };
    });
    const scr = (x, y) => ({ x: plan.ox + x * plan.z, y: plan.oy + y * plan.z });
    const W = Math.round(plan.w * 0.6), H = Math.round(plan.h * 0.6), X = 36, Y = Math.round(1080 - H - 36);
    await to(p, scr(plan.x + plan.w / 2, plan.y + plan.h / 2), 16);
    await p.waitForTimeout(200);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24, e = 1 - Math.pow(1 - t, 3);
      const q = { x: Math.round(plan.x + (X - plan.x) * e), y: Math.round(plan.y + (Y - plan.y) * e), w: Math.round(plan.w + (W - plan.w) * e), h: Math.round(plan.h + (H - plan.h) * e) };
      await p.evaluate(([id, o]) => window.LEStudio.scene.update(id, o), [plan.id, q]);
      const c = scr(q.x + q.w / 2, q.y + q.h / 2);
      await p.mouse.move(c.x, c.y);
      await p.waitForTimeout(24);
    }
    await p.waitForTimeout(700);
    /* Download. */
    await tap(p, p.locator('button:visible:has-text("Download")').first(), 18);
    await p.waitForTimeout(1600);
    await p.mouse.move(1250, 785, { steps: 10 });
    await p.waitForTimeout(500);
    mark('end');
  }
};
