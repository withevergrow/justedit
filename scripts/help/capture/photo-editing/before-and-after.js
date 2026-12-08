/* Before and after: warm edits are on the photo, and Hold to compare flicks to the original. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  posterAt: 0.5,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-08.jpg');
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); c.patch(l.id, { adjust: { brightness: 22, warmth: 45, saturation: 35 } }); });
    await t.panel('apps', { app: 'compare' });
    await p.mouse.move(1100, 720);
    await t.pause(1600);
    t.mark('start');
    await t.pause(500);
    const hold = p.getByRole('button', { name: 'Hold to compare' }).first();
    await t.to(hold, 18);
    await p.mouse.down(); await t.pause(1500); await p.mouse.up(); await t.pause(1100);
    await p.mouse.down(); await t.pause(1400); await p.mouse.up(); await t.pause(1000);
    await p.mouse.move(1150, 740, { steps: 10 });
    await t.pause(600);
    t.mark('end');
  }
};
