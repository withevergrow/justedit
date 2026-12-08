/* Compare two texts: two versions are pasted, shown side by side and then inline. */
'use strict';
const C = require('./_common');
const A = 'Maple Street Bakery\nOpen: 7am to 5pm\nSourdough 4.50\nRye 4.00\nCinnamon buns on Saturday\nCall 555 0100';
const B = 'Maple Street Bakery\nOpen: 7am to 6pm\nSourdough 4.50\nSeeded loaf 4.25\nRye 4.00\nCinnamon buns on Saturday and Sunday\nCall 555 0100';
module.exports = {
  kind: 'clip',
  async run(p, base, t) {
    await C.open(p, base, 'text-diff', 150);
    t.mark('start'); await t.pause(500);
    await t.tap(p.locator('#a'), 18); await p.keyboard.insertText(A); await t.pause(500);
    await t.tap(p.locator('#b'), 18); await p.keyboard.insertText(B); await t.pause(1300);
    await t.tap(p.locator('[data-view="unified"]').first(), 16); await t.pause(1300);
    await t.tap(p.locator('[data-mode="word"]').first(), 14); await t.pause(1300);
    t.mark('end');
  }
};
