/* Flyer maker pictures. */
'use strict';
const M = require('./_maker.js');

module.exports = {
  kind: 'shots',
  timeout: 240000,
  async run(p, base, t) {
    /* Where the makers are: Apps, Quick makers, search for flyer. */
    await t.studio('/studio/?new=1080x1350');
    await p.evaluate(() => LE.makers.ready());
    await t.panel('apps');
    await p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first().click();
    await p.waitForSelector('.mk-search input', { timeout: 30000 });
    await p.locator('.mk-search input').fill('flyer');
    await p.waitForSelector('.mk-card[data-maker="flyer"]');
    await t.pause(900);
    await t.shot('flyer-find', { ring: ['.mk-search input', '.mk-card[data-maker="flyer"]'] });

    await M.story(p, t, {
      id: 'flyer',
      steps: [
        { name: 'flyer-form', ring: ['.mk-modes', '.mk-fillbar'] },
        { do: async () => {
            await M.fill(p, 'headline', 'Fresh bread every morning');
            await M.fill(p, 'subline', 'Sourdough, rye and sweet buns');
            await M.fill(p, 'when', 'Every day from 7 am');
            await M.fill(p, 'where', 'Maple Street Bakery, 14 Maple Street');
          }, top: true, pause: 1500, name: 'flyer-words', ring: ['#mk-headline', '#mk-subline', '#mk-when', '#mk-where'] },
        { do: async () => {
            await M.openFolds(p);
            await M.listRows(p, 'points', ['Sourdough and rye loaves', 'Cakes made to order', 'Free delivery on Saturdays']);
            await M.fill(p, 'cta', 'Order today');
            await M.fill(p, 'contact', 'hello@example.com');
            await M.fill(p, 'link', 'https://example.com');
          }, reveal: '.mk-tier[data-tier="common"] summary', gap: 6, pause: 1800, name: 'flyer-details', ring: ['.mk-field[data-key="points"]', '#mk-link'] },
        { reveal: '.mk-field[data-key="photo"]', gap: 6, name: 'flyer-photo-colour', ring: ['.mk-field[data-key="photo"]', '.mk-field[data-key="accent"]'] },
        { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1500, name: 'flyer-styles', ring: ['.mk-stylebox .mk-style-head'] },
        { do: async () => { await p.locator('.mk-style', { hasText: 'Grand hotel' }).first().click(); await t.pause(1200); },
          reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'flyer-size', ring: ['.mk-sizebox'] },
        { reveal: '.mk-field[data-key="qrlook"]', gap: 6, pause: 1500, name: 'flyer-qr', ring: ['.mk-field[data-key="qrlook"]'] }
      ],
      result: 'flyer-result'
    });
    await t.pause(500);
    await p.getByRole('button', { name: 'Edit details' }).click().catch(() => {});
    await p.waitForSelector('.mk-sheet .mk-render', { timeout: 40000 });
    await t.pause(2000);
    await t.shot('flyer-edit', { ring: ['.mk-eyebrow'] });
  }
};
