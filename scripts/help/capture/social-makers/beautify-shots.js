/* Screenshot beautifier: find it, the form, add a screenshot, frame and backdrop, looks, code, made. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    /* 1. Apps, Quick makers, search. */
    await t.studio('/studio/?new=1080x1080');
    await t.pause(1500);
    await t.panel('apps');
    await p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first().click();
    await p.waitForSelector('input[placeholder="Search makers"]');
    await t.type('input[placeholder="Search makers"]', 'screenshot', 40);
    await t.pause(1800);
    await t.shot('beautify-find', { ring: ['input[placeholder="Search makers"]', p.locator('.mk-card', { hasText: 'Screenshot beautifier' }).first()] });
    /* 2. The form. */
    await t.pause(600);
    await p.locator('.mk-card', { hasText: 'Screenshot beautifier' }).first().click();
    await p.waitForSelector('.mk-sheet .mk-render', { timeout: 60000 });
    await t.pause(3500);
    /* 3. Add a screenshot. */
    await L.addPhotos(p, 'shot', [t.sample.file('assets/photos/collage/screen-01.jpg')]);
    await L.reveal(p, L.field(p, 'shot'), 4);
    await t.shot('beautify-add', { ring: [L.field(p, 'shot').locator('.mk-use')] });
    /* 4. Frame, window, backdrop. */
    await L.openFolds(p);
    await L.reveal(p, L.field(p, 'frame'), 4);
    await t.shot('beautify-frame', { ring: [L.field(p, 'frame'), L.field(p, 'theme')] });
    await L.reveal(p, L.field(p, 'palette'), 4);
    await t.shot('beautify-backdrop', { ring: [L.field(p, 'palette'), L.field(p, 'padding')] });
    /* 5. Looks and size. */
    await L.reveal(p, '.mk-stylebox', 4);
    await L.settle(p, t, 3);
    await L.calm(p);
    await t.shot('beautify-looks', { ring: ['.mk-stylebox', '.mk-sizebox'] });
    /* 6. Fill it in with the bakery's words. */
    await L.fill(p, 'title', 'maplestreetbakery.example');
    await L.fill(p, 'caption', 'Our new online menu is live');
    await L.choose(p, 'palette', 'Peach');
    await L.choose(p, 'corners', 'Round');
    await L.reveal(p, L.field(p, 'title'), 4);
    await L.calm(p);
    await t.shot('beautify-filled', { ring: [L.field(p, 'title'), L.field(p, 'caption')] });
    /* 7. Make it. */
    await L.make(p, t);
    await t.pause(900);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(1200);
    await t.shot('beautify-made');
    /* 8. Code instead of a screenshot. */
    await L.open(p, t, 'beautify');
    await L.choose(p, 'mode', 'Code');
    await L.fill(p, 'code', ['const order = {', '  item: "Seeded loaf",', '  qty: 2,', '  pickup: "Saturday"', '};', '', 'console.log(order);'].join(String.fromCharCode(10)));
    await L.fill(p, 'title', 'order.js');
    await L.calm(p);
    await t.shot('beautify-code', { ring: [L.field(p, 'mode')] });
    await L.openFolds(p);
    await L.reveal(p, L.field(p, 'lang'), 4);
    await L.calm(p);
    await t.shot('beautify-code-options', { ring: [L.field(p, 'lang'), L.field(p, 'numbers')] });
    /* 9. Hide something. */
    await L.open(p, t, 'beautify');
    await t.pause(3000);
    await t.shot('beautify-hide', { ring: ['.mkb-hide'] });
  }
};
