/* QR code page pictures: content, looks, the folds, the scan check and the downloads. */
'use strict';
const Q = require('./_qr.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await Q.page(p, t);
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-open', { ring: ['.qr-tabs', '#cv'], ringPad: 4 });

    await p.click('button[data-t="wifi"]');
    await p.fill('#f-ssid', 'Maple Street Guest');
    await p.fill('#f-password', 'tea-and-cake');
    await Q.settle(p); await t.pause(900);
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-wifi', { ring: ['button[data-t="wifi"]', '#f-ssid', '#f-password'], ringPad: 4 });
    await p.click('button[data-t="link"]');
    await p.fill('#f-url', 'https://example.com');

    await Q.scrollTo(p, '.qr-presets', 80);
    await p.click('button[data-preset="berry"]');
    await Q.settle(p); await t.pause(900);
    await Q.scrollTo(p, '.qr-presets', 80);
    await t.shot('qr-looks', { ring: '.qr-presets', ringPad: 4 });

    await Q.fold(p, 'style');
    await p.click('[data-k="dot-shape"] button[data-v="dots"]');
    await Q.settle(p); await t.pause(900);
    await Q.scrollTo(p, '[data-sec="style"]', 20);
    await t.shot('qr-dots', { ring: ['[data-k="dot-shape"]', '[data-k="corner-frames"]', '[data-k="corner-centres"]'], ringPad: 3 });

    await Q.fold(p, 'color');
    await p.click('[data-k="gradient"] button >> nth=3');
    await Q.settle(p); await t.pause(900);
    await Q.scrollTo(p, '[data-sec="color"]', 20);
    await t.shot('qr-colours', { ring: ['[data-k="colour-pairs"]', '[data-k="dots"]'], ringPad: 3 });
    await Q.scrollTo(p, '[data-k="gradient"]', 90);
    await t.shot('qr-gradient', { ring: '[data-k="gradient"]', ringPad: 3 });
  }
};
