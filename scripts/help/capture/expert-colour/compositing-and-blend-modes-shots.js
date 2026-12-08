/* Compositing: the Layers pane, blend modes and opacity, Blending options, Match colour and Light wrap. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 90000,
  async run(p, base, t) {
    await L.startLayers(p, t);
    await L.panes(p, { layers: true });
    await t.pause(600);
    await t.shot('blend-layers-panel', { el: '#xp-right', pad: 0, ring: '#xp-right .xp-lay-blend select', ringPad: 3 });
    const sel = p.locator('#xp-right .xp-lay-blend select').first();
    await sel.selectOption({ label: 'Overlay' }); await t.pause(1800);
    await t.shot('blend-overlay', { ring: sel, ringPad: 3 });
    await sel.selectOption({ label: 'Multiply' }); await t.pause(1000);
    await L.slide(p, p.locator('#xp-right .xp-lay-props .xp-track').first(), '55%', 14); await t.pause(1800);
    await t.shot('blend-opacity', { ring: '#xp-right .xp-lay-props', ringPad: 3 });
    /* Layers foot buttons */
    await t.shot('blend-layer-buttons', { el: '#xp-right .xp-layers', pad: 4, ring: '#xp-right .xp-lay-foot', ringPad: 2 });
    /* Effects in the Composite category */
    await L.panes(p, {});
    await L.cat(p, 'composite'); await L.reveal(p, 'blend-options'); await t.pause(1000);
    await t.shot('blend-options-card', { el: '#xp-right', pad: 0, ring: '#xp-right [data-card="blend-options"] select', ringPad: 3 });
    await L.reveal(p, 'match-color'); await t.pause(1000);
    await t.shot('blend-match-colour', { el: '#xp-right', pad: 0 });
    await L.reveal(p, 'light-wrap'); await t.pause(1000);
    await t.shot('blend-light-wrap', { el: '#xp-right', pad: 0 });
  }
};
