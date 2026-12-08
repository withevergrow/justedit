/* HDR merge: the middle exposure of the sample brackets, for comparison with the merge. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 90000,
  async run(p, base, t) {
    const files = L.brackets(t.root);
    await t.studio('/studio/?mode=expert');
    await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await p.setInputFiles('#sx-file', files[1]);
    await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1, null, { timeout: 60000 });
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
    await L.panes(p);
    await t.pause(2000);
    const r = await L.screenRect(p);
    const IMG = { x: r.left, y: r.top, width: r.width, height: r.height };
    await p.mouse.move(700, 740); await t.pause(500);
    await t.shot('hdr-middle', { clip: IMG });

  }
};
