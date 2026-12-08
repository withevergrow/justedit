'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.applyTemplate(p, t, 'ig-quote-forest');
    await L.closePanel(p);
    const bar = p.getByRole('button', { name: 'Swap colours, fonts & text' });
    await t.shot('swap-open', { ring: bar });
    await t.tap(bar);
    await t.pause(1800);
    await t.shot('swap-tabs', { ring: '#sx-panel-body [role=tablist]' });
    await t.tap(p.locator('#sx-panel-body button', { hasText: '#c8a96a' }));
    await t.pause(1200);
    const idx = await p.evaluate(() => [...document.querySelectorAll('#sx-panel-body input')].findIndex((i) => /^#C8A96A$/i.test(i.value)));
    const hex = p.locator('#sx-panel-body input').nth(idx);
    await hex.click({ clickCount: 3 });
    await p.keyboard.type('#B23A48', { delay: 40 });
    await p.keyboard.press('Enter');
    await t.pause(1200);
    await t.shot('swap-colour', { ring: p.getByRole('button', { name: 'Change all' }) });
    await t.tap(p.getByRole('button', { name: 'Change all' }));
    await t.pause(1800);
    await t.shot('swap-colour-done');
    await t.tap(p.getByRole('tab', { name: 'Text' }));
    await t.pause(900);
    await p.getByPlaceholder('Find text').fill('Mara Okonkwo');
    await p.getByPlaceholder('Replace with').fill('Asha Rao');
    await t.pause(1500);
    await t.shot('swap-text', { ring: ['#sx-panel-body input[placeholder="Find text"]', '#sx-panel-body input[placeholder="Replace with"]'] });
    console.log(await p.evaluate(() => [...document.querySelectorAll('#sx-panel-body button')].map(b => b.textContent.trim()).join(' | ')));
    await p.getByRole('button', { name: 'Replace all' }).last().click();
    await t.pause(1500);
    await t.shot('swap-text-done');
    await t.tap(p.getByRole('tab', { name: 'Fonts' }));
    await t.pause(1500);
    await t.shot('swap-fonts', { ring: '#sx-panel-body section, #sx-panel-body .sx-card' });
    await t.tap(p.getByRole('tab', { name: 'Styles' }));
    await t.pause(1500);
    await t.shot('swap-styles');
  }
};
