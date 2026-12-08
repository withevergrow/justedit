/* Before and after: the toolbar button, the panel, the original shown while held, and the side-by-side picture. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/people-08.jpg');
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); c.patch(l.id, { adjust: { brightness: 22, warmth: 45, saturation: 35 } }); });
    await t.pause(800);
    await t.shot('compare-toolbar', { ring: p.locator('button:visible:has-text("Hold to compare")').first() });
    await t.panel('apps', { app: 'compare' });
    await p.mouse.move(1150, 740);
    await t.pause(800);
    await t.shot('compare-panel', { ring: '#sx-panel-body' });
    const hold = p.getByRole('button', { name: 'Hold to compare' }).first();
    await t.to(hold, 6); await p.mouse.down(); await t.pause(900);
    await t.shot('compare-held');
    await p.mouse.up(); await t.pause(500);
    await p.mouse.move(1150, 740);
    await t.shot('compare-edited');
    /* The side-by-side picture, built the way the Download button builds it, shown full window. */
    const url = await p.evaluate(async () => {
      const c = window.LEStudio, img = c.targetImage();
      const before = LE.fit(c.mem[img.src].canvas, 900);
      const after = await c.scene.render(Math.min(1, 900 / Math.max(c.doc().width, c.doc().height)));
      return LE.sideBySide(before, after, { before: 'Original', after: 'Edited' }).toDataURL('image/jpeg', 0.9);
    });
    await p.evaluate((u) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#eef0f3;display:flex;align-items:center;justify-content:center'; d.innerHTML = '<img style="max-width:92%;max-height:92%;box-shadow:0 10px 40px rgba(0,0,0,.25)" src="' + u + '">'; document.body.appendChild(d); }, url);
    await t.pause(700);
    await t.shot('compare-download');
  }
};
