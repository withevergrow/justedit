/* QR code page pictures: logo and photo, frames and stickers, margin, the scan check, downloads and Make many. */
'use strict';
const Q = require('./_qr.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await Q.page(p, t);
    await p.click('button[data-preset="forest"]');
    await Q.settle(p);

    await Q.fold(p, 'picture');
    await p.click('[data-k="centre-logo"] button[data-v="cup"]');
    await Q.settle(p); await t.pause(900);
    await Q.scrollTo(p, '[data-sec="picture"]', 20);
    await t.shot('qr-logo', { ring: ['[data-k="centre-logo"]', '[data-sec="picture"] label.qr-file >> nth=0'], ringPad: 3 });
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-logo-result', { ring: '#cv', ringPad: 2 });
    await p.click('[data-k="centre-logo"] button[data-v="none"]');
    await p.setInputFiles('[data-sec="picture"] label.qr-file >> nth=1 >> input', t.sample.photo(1));
    await p.waitForFunction(() => !!LEQrPage.editor.spec().picture);
    await Q.settle(p); await t.pause(1200);
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-photo-result', { ring: '#cv', ringPad: 2 });
    await Q.scrollTo(p, '[data-k="dimming"]', 300);
    await t.shot('qr-photo', { ring: ['[data-k="dimming"]', '[data-sec="picture"] label.qr-file >> nth=1'], ringPad: 3 });
    await p.click('[data-remove="picture"]');
    await Q.settle(p);

    await Q.fold(p, 'frame');
    await p.click('[data-k="frame"] button[data-v="label"]');
    await p.fill('#f-cta', 'Scan for the menu');
    await Q.settle(p); await t.pause(900);
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-frame-result', { ring: '#cv', ringPad: 2 });
    await Q.scrollTo(p, '[data-sec="frame"]', 20);
    await t.shot('qr-frame', { ring: ['[data-k="frame"]', '#f-cta'], ringPad: 3 });
    await p.click('[data-k="frame"] button[data-v="none"]');
    await p.click('button[data-sticker="bubble"]');
    await Q.settle(p); await t.pause(1200);
    await Q.scrollTo(p, '.qr-stickers', 30);
    await t.shot('qr-sticker', { ring: '.qr-stickers', ringPad: 3 });
    await Q.scrollTo(p, '.qr-app', 14);
    await t.shot('qr-sticker-result');
  }
};
