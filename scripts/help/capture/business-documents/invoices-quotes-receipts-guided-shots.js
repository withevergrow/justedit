/* The guided questions: the start, who is it for, what are you billing for, the finished screen. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 90000,
  async run(p, base, t) {
    await L.open(p, base, 'kind=invoice&country=GB');
    await t.shot('docs-intro', { ring: ['[data-act="wz-next"]'], ringPad: 5 });
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(900);
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(900);
    await t.shot('docs-wizard-client', { ring: '[data-act="wz-next"]', ringPad: 5 });
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(900);
    /* jump to the last step with Skip to finish */
    await p.locator('[data-act="wz-skip"], button:has-text("Skip to finish")').first().click();
    await t.pause(1200);
    await t.shot('docs-wizard-done', { ring: '[data-act="docs-pdf"]', ringPad: 5 });
  }
};
