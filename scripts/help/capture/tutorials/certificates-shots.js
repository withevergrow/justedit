'use strict';
const C = require('./_cert.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.openMaker(p, t);
    await t.shot('certs-maker');
    const forBox = p.locator('textarea:visible').first();
    await forBox.click();
    await p.keyboard.press('Control+A');
    await p.keyboard.insertText('for taking part in the Year 5 science fair');
    await t.pause(1500);
    await t.shot('certs-wording', { ring: ['textarea:visible >> nth=0'] });
    await t.shot('certs-many', { ring: '.mk-foot .mk-many' });
    await p.locator('.mk-foot .mk-many').click();
    await p.waitForFunction(() => document.querySelector('.vx-map'), null, { timeout: 30000 });
    await C.hideToast(p);
    await p.locator('#sx-panel-body button:visible:has-text("Your list")').first().click();
    await C.paste(p, t, false);
    await p.mouse.move(1180, 760);
    await t.shot('certs-list', { ring: ['textarea.vx-paste'] });
    await C.wizard(p, t, false, async (k) => {
      if (k === 'check') await t.shot('certs-match', { ring: '#sx-panel-body button.vx-next' });
      if (k === 'preview') await t.shot('certs-check', { ring: '#sx-panel-body button.vx-next' });
      if (k === 'create') await t.shot('certs-preview', { ring: '#sx-panel-body button.vx-next' });
      if (k === 'choose') await t.shot('certs-create', { ring: '#sx-panel-body button.vx-next' });
    });
    await t.shot('certs-done');
  }
};
