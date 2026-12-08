/* Liquify: the tool, its options bar, strokes that reshape the picture, the face-aware card. */
'use strict';
const L = require('./_lib');
const PHOTO = '/assets/photos/stock/portrait-business/portrait-business-009-full.jpg';
module.exports = {
  kind: 'shots',
  timeout: 40000,
  init: () => { try { localStorage.setItem('le-expert-liquify', JSON.stringify({ tool: 'forward', size: 120, pressure: 0.55, density: 0.7 })); } catch (e) { /* storage blocked */ } },
  async run(p, base, t) {
    await L.start(p, t, PHOTO);
    await L.tool(p, 'liquify'); await t.pause(1800);
    await p.mouse.move(950, 400); await t.pause(300);
    const r = await L.screenRect(p);
    const at = (fx, fy) => [r.left + r.width * fx, r.top + r.height * fy];
    const FACE = { x: r.left + r.width * 0.1, y: r.top + r.height * 0.1, width: r.width * 0.8, height: r.height * 0.6 };
    await t.shot('liquify-tool', { ring: p.locator('button[aria-label^="Liquify"]').first() });
    await t.shot('liquify-options', { clip: { x: 0, y: 48, width: 845, height: 90 }, ring: p.locator('#xp-opts, .xp-opts').first() });
    await t.shot('liquify-before', { clip: FACE });
    const stroke = async (a, b) => {
      const [x0, y0] = at(a[0], a[1]), [x1, y1] = at(b[0], b[1]);
      await p.mouse.move(x0, y0, { steps: 6 }); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 18 }); await p.mouse.up(); await t.pause(1500);
    };
    /* Slim the jaw: push both sides inwards, a gentle slim. */
    await stroke([0.30, 0.48], [0.37, 0.54]);
    await stroke([0.70, 0.48], [0.63, 0.54]);
    await p.mouse.move(950, 400, { steps: 6 }); await t.pause(2000);
    await t.shot('liquify-after', { clip: FACE });
  }
};
