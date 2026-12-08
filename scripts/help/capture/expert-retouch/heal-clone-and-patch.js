/* Heal brush: three clicks remove three bushes from the dunes, then the split view compares before and after. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.88,
  timeout: 40000,
  init: () => { try { localStorage.setItem('le-expert-spot', JSON.stringify({ size: 85, hardness: 0.5, opacity: 1, aligned: true })); } catch (e) { /* storage blocked */ } },
  async run(p, base, t) {
    await L.start(p, t, L.DUNES);
    await p.mouse.move(620, 740);
    await t.pause(1200);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('button[aria-label^="Heal ("]').first(), 18);
    await t.pause(800);
    const r = await L.screenRect(p);
    for (const [fx, fy] of [[0.845, 0.565], [0.2435, 0.472], [0.2055, 0.468]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      await p.mouse.move(x, y, { steps: 22 }); await t.pause(250);
      await p.mouse.click(x, y);
      await t.pause(1500);
    }
    await t.tap(p.getByRole('button', { name: 'Done' }).first(), 14);
    await p.evaluate(() => { const T = window.LE.expert.tools; if (T.active() !== 'move') T.activate('move'); window.LEStudio.scene.select([]); });
    await t.pause(600);
    const btn = await L.split(p, t);
    await t.tap(btn, 16);
    await p.mouse.move(620, 740, { steps: 14 });
    await t.pause(1200);
    t.mark('end');
  }
};
