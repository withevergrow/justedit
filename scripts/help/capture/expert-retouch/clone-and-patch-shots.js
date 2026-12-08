/* Clone and Patch: options bars, the clone source, the patch outline. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 40000,
  init: () => { try { localStorage.setItem('le-expert-spot', JSON.stringify({ size: 70, hardness: 0.6, opacity: 1, aligned: true })); localStorage.setItem('le-expert-patch', JSON.stringify({ mode: 'clone', feather: 8, opacity: 1 })); } catch (e) { /* storage blocked */ } },
  async run(p, base, t) {
    await L.start(p, t, L.COURT);
    const at = async (fx, fy) => { const r = await L.screenRect(p); return [r.left + r.width * fx, r.top + r.height * fy]; };
    const CROP = { x: 380, y: 360, width: 460, height: 300 };

    /* Clone: Alt-click a clean source, then paint over the ball. */
    await L.tool(p, 'clone'); await t.pause(1200);
    await t.shot('clone-options', { clip: { x: 0, y: 48, width: 845, height: 90 }, ring: p.getByRole('button', { name: 'Aligned' }).first() });
    const [sx, sy] = await at(0.50, 0.62);
    await p.mouse.move(sx, sy, { steps: 8 }); await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.up(); await p.keyboard.up('Alt'); await t.pause(800);
    const [bx, by] = await at(0.676, 0.683);
    await p.mouse.move(bx - 6, by, { steps: 8 }); await p.mouse.down(); await p.mouse.move(bx + 6, by, { steps: 6 }); await p.mouse.move(bx, by + 4, { steps: 4 }); await p.mouse.up();
    await t.pause(3000);
    await p.mouse.move(950, 300, { steps: 6 }); await t.pause(800);
    await t.shot('clone-result', { clip: CROP });

    /* Undo the clone so the ball is back for the patch. */
    await p.evaluate(() => window.LEStudio.cmd('undo')); await t.pause(2500);

    /* Patch: an outline around the shadow, before it is dragged. */
    await L.tool(p, 'patch'); await t.pause(1000);
    await t.shot('patch-options', { clip: { x: 0, y: 48, width: 845, height: 90 } });
    const pts = [[0.648, 0.640], [0.706, 0.640], [0.706, 0.718], [0.648, 0.718]];
    for (const [fx, fy] of pts) { const [x, y] = await at(fx, fy); await p.mouse.move(x, y, { steps: 5 }); await p.mouse.click(x, y); await t.pause(250); }
    const [x0, y0] = await at(pts[0][0], pts[0][1]);
    await p.mouse.move(x0, y0, { steps: 5 }); await p.mouse.click(x0, y0); await t.pause(800);
    await t.shot('patch-outline', { clip: CROP });
    const [cx, cy] = await at(0.677, 0.68), [dx, dy] = await at(0.60, 0.62);
    await p.mouse.move(cx, cy, { steps: 6 }); await p.mouse.down(); await p.mouse.move(dx, dy, { steps: 22 }); await t.pause(300); await p.mouse.up();
    await t.pause(3000);
    await p.mouse.move(950, 300, { steps: 6 }); await t.pause(800);
    await t.shot('patch-result', { clip: CROP });
  }
};
