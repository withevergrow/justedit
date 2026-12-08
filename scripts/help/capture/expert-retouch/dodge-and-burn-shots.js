/* Dodge and burn: the tool, its options bar and strokes that lighten the face and darken the edge. */
'use strict';
const L = require('./_lib');
const PHOTO = '/assets/photos/stock/portrait-business/portrait-business-004-full.jpg';
module.exports = {
  kind: 'shots',
  timeout: 40000,
  init: () => { try { localStorage.setItem('le-expert-dodge', JSON.stringify({ size: 110, hardness: 0.2, flow: 0.7, mode: 'dodge', exposure: 70, range: 'midtones', protect: true })); } catch (e) { /* storage blocked */ } },
  async run(p, base, t) {
    await L.start(p, t, PHOTO);
    await L.tool(p, 'dodge'); await t.pause(1500);
    await p.mouse.move(950, 400); await t.pause(400);
    const r = await L.screenRect(p);
    const at = (fx, fy) => [r.left + r.width * fx, r.top + r.height * fy];
    const FACE = { x: r.left + r.width * 0.12, y: r.top + r.height * 0.0, width: r.width * 0.76, height: r.height * 0.62 };
    await t.shot('dodge-before', { clip: FACE });
    await t.shot('dodge-tool', { ring: p.locator('button[aria-label^="Dodge and burn ("]').first() });
    await t.shot('dodge-options', { clip: { x: 0, y: 48, width: 845, height: 90 }, ring: '[data-dbmode]' });
    const stroke = async (pts) => {
      const [x0, y0] = at(pts[0][0], pts[0][1]);
      await p.mouse.move(x0, y0, { steps: 6 }); await p.mouse.down();
      for (const q of pts.slice(1)) { const [x, y] = at(q[0], q[1]); await p.mouse.move(x, y, { steps: 10 }); }
      await p.mouse.up(); await t.pause(2200);
    };
    /* Dodge: forehead and both cheeks. */
    for (let i = 0; i < 2; i++) {
      await stroke([[0.42, 0.14], [0.50, 0.12], [0.58, 0.14]]);
      await stroke([[0.40, 0.30], [0.44, 0.34]]);
      await stroke([[0.60, 0.30], [0.56, 0.34]]);
    }
    /* X swaps to Burn: darken the sides of the face. */
    await p.keyboard.press('x'); await t.pause(500);
    for (let i = 0; i < 2; i++) {
      await stroke([[0.37, 0.20], [0.37, 0.32], [0.40, 0.42]]);
      await stroke([[0.63, 0.20], [0.63, 0.32], [0.60, 0.42]]);
    }
    await p.mouse.move(950, 400, { steps: 6 }); await t.pause(1500);
    await t.shot('dodge-after', { clip: FACE });
    await t.shot('dodge-burn-mode', { clip: { x: 0, y: 48, width: 845, height: 90 }, ring: '[data-dbmode]' });
  }
};
