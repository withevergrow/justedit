/* Scopes and compare: histogram, waveform, vectorscope, clipping and the three compare views. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 90000,
  async run(p, base, t) {
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.panes(p, { scopes: true });
    await L.addFx(p, 'vibrance', {});
    await t.pause(500);
    const scopes = p.locator('#xp-right').getByRole('button');
    await t.shot('scopes-histogram', { el: '#xp-right', pad: 0, ring: '#xp-right button:has-text("Histogram")', ringPad: 3 });
    await t.tap(p.locator('#xp-right button:has-text("Waveform")').first(), 8); await t.pause(1200);
    await t.shot('scopes-waveform', { el: '#xp-right', pad: 0, ring: '#xp-right button:has-text("Waveform")', ringPad: 3 });
    await t.tap(p.locator('#xp-right button:has-text("Vectorscope")').first(), 8); await t.pause(1200);
    await t.shot('scopes-vectorscope', { el: '#xp-right', pad: 0, ring: '#xp-right button:has-text("Vectorscope")', ringPad: 3 });
    await t.tap(p.locator('#xp-right button:has-text("Histogram")').first(), 8); await t.pause(800);
    /* Clipping overlay on the photo */
    await t.tap(p.locator('#xp-right button[aria-label^="Show highlight clipping"]').first(), 8); await t.pause(1500);
    await t.shot('scopes-clipping', { ring: '#xp-right button[aria-label^="Show highlight clipping"]', ringPad: 3 });
    await p.locator('#xp-right button[aria-label^="Show highlight clipping"]').first().click(); await t.pause(500);
    /* Compare views */
    const split = p.locator('#xp-right [data-xp-cmp="split"]').first();
    await t.tap(split, 8); await t.pause(1800);
    await t.shot('compare-split', { ring: '#xp-right .xp-cmp-seg', ringPad: 3 });
    await t.tap(p.locator('#xp-right [data-xp-cmp="side"]').first(), 8).catch(() => {});
    await t.pause(1800);
    await t.shot('compare-side', { ring: '#xp-right .xp-cmp-seg', ringPad: 3 });
  }
};
