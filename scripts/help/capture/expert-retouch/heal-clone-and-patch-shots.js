/* Heal, Clone and Patch: where the tools are, their options bars, and a result. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 40000,
  init: () => { try { localStorage.setItem('le-expert-spot', JSON.stringify({ size: 85, hardness: 0.5, opacity: 1, aligned: true })); } catch (e) { /* storage blocked */ } },
  async run(p, base, t) {
    await L.start(p, t, L.DUNES);
    const at = async (fx, fy) => { const r = await L.screenRect(p); return [r.left + r.width * fx, r.top + r.height * fy]; };
    const BAR = { x: 0, y: 48, width: 845, height: 90 };

    await t.shot('heal-before', { clip: { x: 352, y: 330, width: 460, height: 300 } });
    /* Heal */
    await L.tool(p, 'heal'); await t.pause(1200);
    await t.shot('heal-tool', { ring: p.locator('button[aria-label^="Heal ("]').first() });
    await t.shot('heal-options', { clip: { x: 0, y: 48, width: 845, height: 90 }, ring: p.getByRole('button', { name: 'Source' }).first() });
    /* Alt-click picks a source: the brush ring sits on the clean sand where the repair will copy from. */
    const [sx, sy] = await at(0.75, 0.585);
    await p.mouse.move(sx, sy, { steps: 8 }); await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.up(); await p.keyboard.up('Alt'); await t.pause(600);
    await t.shot('heal-source', { clip: { x: 352, y: 330, width: 460, height: 300 } });
  }
};
