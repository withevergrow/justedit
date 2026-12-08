/* Annotate pictures: Highlight, Highlight box and Note, each used once on the invoice. */
'use strict';
const L = require('./_lib');
const tile = (p, n) => p.locator('#ps-panel-body').getByRole('button', { name: n, exact: true }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await p.mouse.move(700, 790);
    await t.shot('annotate-tools', { ring: ['#ps-panel-body button:has-text("Highlight")', '#ps-panel-body button:has-text("Note")'], ringPad: 4 });

    await tile(p, 'Highlight').click();
    await t.pause(500);
    await p.mouse.move(644, 418);
    await p.mouse.down();
    await p.mouse.move(800, 418, { steps: 12 });
    await p.mouse.up();
    await t.pause(500);
    await p.keyboard.press('Escape');
    await t.pause(600);
    await t.shot('highlight-result', { clip: { x: 560, y: 360, width: 700, height: 150 } });

    await tile(p, 'Highlight box').click();
    await t.pause(500);
    await p.mouse.move(1030, 560);
    await p.mouse.down();
    await p.mouse.move(1190, 585, { steps: 12 });
    await p.mouse.up();
    await t.pause(500);
    await p.keyboard.press('Escape');
    await t.pause(600);
    await t.shot('hlbox-result', { clip: { x: 560, y: 500, width: 700, height: 120 } });

    await tile(p, 'Note').click();
    await t.pause(500);
    await p.mouse.click(1010, 300);
    await t.pause(900);
    await p.keyboard.type('Please check the retouching count.', { delay: 8 });
    await t.pause(600);
    await t.shot('note-result');
  }
};
