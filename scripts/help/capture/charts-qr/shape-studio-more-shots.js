/* Shape studio pictures: the stage bar, downloads, backdrop and outline, style mixes and saved shapes. */
'use strict';
const S = require('./_shape.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await S.open(p, t);
    await p.locator('.sx-lab-tile', { hasText: 'Daisy' }).first().click();
    await t.pause(1500);
    await t.shot('shapes-stagebar', { ring: ['#ss-rand', '#ss-undo', '#ss-redo', '#ss-fav', '#ss-zoom'], ringPad: 3 });
    await t.shot('shapes-downloads', { ring: ['#ss-copy', '#ss-fmt', '#ss-dl', '#ss-studio'], ringPad: 3 });

    await p.click('#ss-rand');
    await t.pause(1500);
    await t.shot('shapes-random', { ring: ['#ss-rand', '#ss-art'], ringPad: 3 });

    await S.right(p, '#ss-bgon', 120);
    await p.click('#ss-bgon');
    await t.pause(800);
    await S.right(p, '#ss-bgon', 120);
    await t.shot('shapes-backdrop', { ring: ['#ss-bgon'], ringPad: 6 });
    await p.locator('.sx-lab-insp').getByText('Outline', { exact: true }).first().click();
    await t.pause(700);
    await p.locator('label:has(#ss-lineon), #ss-lineon').first().click({ force: true });
    await t.pause(900);
    await S.right(p, '#ss-lineon', 120);
    await t.shot('shapes-line', { ring: ['#ss-line-rows'], ringPad: 4 });

    await p.fill('#ss-q', '');
    await p.click('#ss-t-mixes');
    await t.pause(900);
    await t.shot('shapes-mixes-list', { ring: ['#ss-t-mixes', '#ss-lib'], ringPad: 3 });
    await p.locator('#ss-lib .sx-lab-tile, #ss-lib .ss-pick', { hasText: 'Topo bloom' }).first().click();
    await t.pause(1600);
    await S.right(p, '#ss-layers-sec', 0);
    await t.shot('shapes-layers', { ring: ['#ss-layers', '#ss-add-layer'], ringPad: 3 });
    await S.right(p, '#ss-place-sec', 0);
    await t.shot('shapes-place', { ring: ['#ss-place-sec'], ringPad: 3 });

    await p.click('#ss-fav');
    await t.pause(500);
    await p.click('#ss-t-presets');
    await t.pause(600);
    await p.locator('.sx-lab-tile', { hasText: 'Golden spiral' }).first().hover();
    await p.locator('.sx-lab-tile', { hasText: 'Golden spiral' }).first().locator('.sx-lab-star, .ss-star, [data-fav]').first().click({ timeout: 3000 }).catch(() => console.log('no star on tile'));
    await t.pause(3600);
    await p.click('#ss-t-saved');
    await t.pause(1200);
    await t.shot('shapes-saved', { ring: ['#ss-t-saved', '#ss-lib'], ringPad: 3 });
  }
};
