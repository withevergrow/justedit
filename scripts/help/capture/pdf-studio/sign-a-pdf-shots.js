/* Sign pictures: the four ways to make a signature, initials, extras, placing, and signing every page. */
'use strict';
const L = require('./_lib');

const tab = (p, name) => p.locator('.ps-pane[data-pane="sign"] .ps-tab').filter({ hasText: name });

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('offer-letter'), 'sign');
    await L.noHint(p);
    /* Draw: a hand-drawn looking squiggle on the pad. */
    const box = await p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
    await p.mouse.move(box.x + 30, box.y + 95);
    await p.mouse.down();
    const pts = [[20, -30], [34, 10], [48, -34], [60, 12], [76, -10], [92, -22], [108, 14], [124, -8], [150, -14], [180, 4], [215, -18], [235, 0]];
    for (const [dx, dy] of pts) await p.mouse.move(box.x + 30 + dx, box.y + 95 + dy, { steps: 6 });
    await p.mouse.up();
    await t.pause(500);
    await p.mouse.move(700, 780);
    await t.shot('sign-draw', { ring: '.ps-pane[data-pane="sign"] .ps-pad', ringPad: 4 });

    await tab(p, 'Type').click();
    await p.locator('.ps-pane[data-pane="sign"] input[type=text]').first().fill('Asha Rao');
    await t.pause(700);
    await t.shot('sign-type', { ring: '.ps-pane[data-pane="sign"] input[type=text]', ringPad: 5 });

    await tab(p, 'Upload').click();
    await t.pause(700);
    await t.shot('sign-upload', { ring: tab(p, 'Upload'), ringPad: 4 });
    await tab(p, 'Saved').click();
    await t.pause(700);
    await t.shot('sign-saved', { ring: tab(p, 'Saved'), ringPad: 4 });

    await p.locator('.ps-pane[data-pane="sign"] .ps-seg button, .ps-pane[data-pane="sign"] > .ps-seg button').filter({ hasText: 'Initials' }).first().click();
    await t.pause(800);
    await t.shot('sign-initials', { ring: p.locator('.ps-pane[data-pane="sign"] button').filter({ hasText: 'Initials' }).first(), ringPad: 5 });
    await p.locator('.ps-pane[data-pane="sign"] button').filter({ hasText: 'Signature' }).first().click();
    await t.pause(500);

    /* Place a typed signature and a date. */
    await tab(p, 'Type').click();
    await p.locator('.ps-pane[data-pane="sign"] input[type=text]').first().fill('Asha Rao');
    await t.pause(400);
    await p.click('.ps-place');
    await t.pause(400);
    await p.mouse.click(760, 610);
    await t.pause(900);
    await t.shot('sign-placed');
    await p.keyboard.press('Escape');

    const ex = p.locator('.ps-pane[data-pane="sign"]').getByText('Also add').first();
    await ex.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('sign-also-add', { el: '#ps-panel', pad: 4, ring: ex, ringPad: 6 });

    const every = p.locator('.ps-pane[data-pane="sign"]').getByText('Every page: initials, date or signature').first();
    await every.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('sign-every-page', { el: '#ps-panel', pad: 4, ring: every, ringPad: 6 });
  }
};
