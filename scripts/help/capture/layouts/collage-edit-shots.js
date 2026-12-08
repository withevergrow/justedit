/* Collage maker pictures of working on the page itself: swap, move or zoom inside a cell, replace a photo. */
'use strict';
const C = require('./_collage.js');

const cells = (p) => p.evaluate(() => {
  const c = window.LEStudio, m = window.LEStudioCollage.meta(c);
  return m.order.map((sid) => { const l = c.scene.layers().find((x) => x.slot && x.slot.id === sid); const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, id: l.id }; });
});

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.built(p, t);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(600);
    const at = await cells(p);

    /* Replace: click a photo, the Replace chip appears on it. */
    await p.mouse.click(at[1].x, at[1].y);
    await t.pause(1500);
    const rep = p.getByRole('button', { name: 'Replace photo' }).first();
    await rep.click();
    await t.pause(1200);
    await t.shot('collage-replace');
    await p.evaluate(() => window.LEStudio.closeModal());
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(500);

    /* Swap: drag the first photo onto the last, then show the result with both cells ringed. */
    const A = { x: at[0].x - 60, y: at[0].y - 70 }, B = { x: at[3].x + 50, y: at[3].y - 50 };
    await p.mouse.move(A.x, A.y);
    await p.mouse.down();
    await p.mouse.move(B.x, B.y, { steps: 20 });
    await t.pause(300);
    await p.mouse.up();
    await t.pause(600);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.panel('apps', { app: 'collage' });
    await p.mouse.move(1200, 760, { steps: 6 });
    await p.evaluate((list) => list.forEach((c, i) => {
      const d = document.createElement('div'); d.id = '__cell' + i;
      d.style.cssText = 'position:fixed;pointer-events:none;left:' + (c.x - c.w / 2) + 'px;top:' + (c.y - c.h / 2) + 'px;width:' + c.w + 'px;height:' + c.h + 'px';
      document.body.appendChild(d);
    }), [at[0], at[3]]);
    await t.pause(500);
    await t.shot('collage-swapped', { ring: ['#__cell0', '#__cell1'], ringPad: -4 });
    await p.evaluate(() => document.querySelectorAll('#__cell0,#__cell1').forEach((e) => e.remove()));

    /* Move or zoom: double-click a cell. */
    const at2 = await cells(p);
    await p.mouse.dblclick(at2[1].x, at2[1].y);
    await t.pause(900);
    await p.mouse.move(at2[1].x, at2[1].y);
    await p.mouse.wheel(0, -300);
    await t.pause(700);
    await t.shot('collage-zoom');
  }
};
