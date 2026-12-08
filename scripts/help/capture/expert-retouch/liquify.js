/* Liquify: the tool is chosen, a few forward-warp strokes slim the jaw and lift the smile, then the split view compares. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  timeout: 40000,
  init: () => { try { localStorage.setItem('le-expert-liquify', JSON.stringify({ tool: 'forward', size: 120, pressure: 0.55, density: 0.7 })); } catch (e) { /* storage blocked */ } },
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg');
    await p.mouse.move(620, 740); await t.pause(1200);
    t.mark('start');
    await t.pause(400);
    await t.tap(p.locator('button[aria-label^="Liquify"]').first(), 18);
    await t.pause(1500);
    const r = await L.screenRect(p);
    const at = (fx, fy) => [r.left + r.width * fx, r.top + r.height * fy];
    const stroke = async (a, b) => {
      const [x0, y0] = at(a[0], a[1]), [x1, y1] = at(b[0], b[1]);
      await p.mouse.move(x0, y0, { steps: 16 }); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 26 }); await p.mouse.up(); await t.pause(1400);
    };
    for (let i = 0; i < 1; i++) {
      await stroke([0.30, 0.48], [0.38, 0.55]);
      await stroke([0.70, 0.48], [0.62, 0.55]);
    }
    await t.tap(p.getByRole('button', { name: 'Done' }).first(), 14);
    await p.evaluate(() => { const T = window.LE.expert.tools; if (T.active() !== 'move') T.activate('move'); window.LEStudio.scene.select([]); });
    await t.pause(700);
    const btn = await L.split(p, t);
    await t.tap(btn, 16);
    await p.mouse.move(620, 740, { steps: 14 });
    await t.pause(1200);
    t.mark('end');
  }
};
