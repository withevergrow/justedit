/* PDF Studio tour pictures: the start screen, an open file, the rail, Save PDF and the page controls. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await t.pause(1200);
    await t.shot('tour-start', { ring: p.getByRole('button', { name: 'Choose files' }), ringPad: 8 });

    await L.choose(p, t, t.sample.pdf('tenancy-agreement'));
    await L.noHint(p);
    await p.mouse.move(700, 790);
    await t.shot('tour-opened');
    await t.shot('tour-rail', { ring: '#ps-rail', ringPad: 4, clip: { x: 0, y: 0, width: 640, height: 800 } });

    await t.shot('tour-save', { ring: '[data-act="save"]', ringPad: 5, clip: { x: 640, y: 0, width: 640, height: 130 } });
    await t.shot('tour-status', { ring: ['.ps-status-c', '.ps-status-r'], ringPad: 4, clip: { x: 0, y: 700, width: 1280, height: 100 } });

    await L.rail(p, t, 'edit', true);
    await t.shot('tour-quickbar', { ring: '#ps-ctx', ringPad: 4 });

    await p.locator('[data-save-options]').click();
    await t.pause(700);
    const tryIt = p.getByRole('button', { name: 'Try it' });
    if (await tryIt.count()) { await tryIt.click(); await t.pause(1000); }
    await t.shot('tour-save-options', { ring: '#ps-panel' });
  }
};
